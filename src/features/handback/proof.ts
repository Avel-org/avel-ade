// Checking a factory receipt on this device. The ADE only ever checks; it never signs and never holds a signing key.
// The signature covers the receipt's canonical JSON (keys sorted, no spaces: RFC 8785 for this payload's plain
// strings and numbers), and the digest is SHA-256 of the same bytes, so anyone can recompute both.

export interface Receipt {
  id: string
  module: string
  commit: string
  verdict: 'verified' | 'rejected'
  lockedTests: string
  hiddenTests: string
  reviewers: number
  signedBy: string
  createdAt: string
}

export interface SignedReceipt {
  receipt: Receipt
  /** hex SHA-256 of the canonical receipt */
  digest: string
  /** base64 Ed25519 signature over the canonical receipt */
  signature: string
}

const sorted = (v: unknown): unknown =>
  Array.isArray(v)
    ? v.map(sorted)
    : v && typeof v === 'object'
      ? Object.fromEntries(
          Object.keys(v as Record<string, unknown>)
            .sort()
            .map((k) => [k, sorted((v as Record<string, unknown>)[k])]),
        )
      : v

export const canonical = (v: unknown) => JSON.stringify(sorted(v))
const bytes = (s: string) => new TextEncoder().encode(s)
const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('')
export const b64 = (b: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(b)))
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0))

export const sha256 = async (text: string) => hex(await crypto.subtle.digest('SHA-256', bytes(text)))

export interface ProofCheck {
  digest: boolean
  signature: boolean
  ok: boolean
}

/** Recompute the digest and check the Ed25519 signature with the factory's public key (raw 32 bytes). */
export async function checkReceipt(signed: SignedReceipt, publicKeyRaw: ArrayBuffer): Promise<ProofCheck> {
  const text = canonical(signed.receipt)
  const digest = (await sha256(text)) === signed.digest
  const key = await crypto.subtle.importKey('raw', publicKeyRaw, { name: 'Ed25519' }, false, ['verify'])
  const signature = await crypto.subtle.verify({ name: 'Ed25519' }, key, unb64(signed.signature), bytes(text))
  return { digest, signature, ok: digest && signature }
}
