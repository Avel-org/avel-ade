// A stand-in for the factory, for the demo only. The real factory runs the locked and hidden tests in its own room
// and signs with a key held in its KMS; the ADE never sees that key. Here a throwaway key pair is made in the browser
// so the ADE's check (src/features/handback/proof.ts) runs against a real Ed25519 signature.
import { b64, canonical, type Receipt, type SignedReceipt, sha256 } from './proof'

export const FACTORY_STAGES = [
  { label: 'Received', detail: 'commit 3f2c91e and 1,284 log events' },
  { label: 'Locked tests', detail: '3 of 3 pass in the factory’s own room' },
  { label: 'Hidden tests', detail: '6 of 6 pass · you see the count, never the tests' },
  { label: 'Review', detail: '2 reviewers' },
  { label: 'Signed', detail: 'Gate 3 · Ed25519 · key g3-2026-12' },
]

export async function factorySign(
  fields: Partial<Receipt> = {},
): Promise<{ signed: SignedReceipt; publicKey: ArrayBuffer }> {
  const keys = (await crypto.subtle.generateKey({ name: 'Ed25519' }, false, ['sign', 'verify'])) as CryptoKeyPair
  const receipt: Receipt = {
    id: 'rcpt-m4-0007',
    module: 'M4 Refunds',
    commit: '3f2c91e',
    verdict: 'verified',
    lockedTests: '3/3',
    hiddenTests: '6/6',
    reviewers: 2,
    signedBy: 'gate-3 · g3-2026-12',
    createdAt: new Date().toISOString().slice(0, 16) + 'Z',
    ...fields,
  }
  const text = canonical(receipt)
  const signature = b64(await crypto.subtle.sign({ name: 'Ed25519' }, keys.privateKey, new TextEncoder().encode(text)))
  const publicKey = await crypto.subtle.exportKey('raw', keys.publicKey)
  return { signed: { receipt, digest: await sha256(text), signature }, publicKey }
}

/** The same receipt with one field changed after signing, to show a tampered copy failing the check. */
export const tamper = (s: SignedReceipt): SignedReceipt => ({ ...s, receipt: { ...s.receipt, commit: 'a8d04b1' } })
