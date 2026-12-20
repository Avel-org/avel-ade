// RFC 8785 (JSON Canonicalization Scheme): one byte-exact JSON text per value, so a hash over it means the same thing
// on every machine and every version. The log's chain and the hand-back bundle are hashed over this, never over
// JSON.stringify output.
//
// - Object keys sorted by UTF-16 code units (JavaScript's own string order), no whitespace.
// - Numbers as ECMAScript writes them (RFC 8785 §3.2.2.3 specifies exactly that); NaN and Infinity refused.
// - Strings escaped as JSON.stringify does; a lone surrogate is refused, since it isn't valid Unicode.
// - Only plain values: a Date, Map, class instance or function is refused, so a value can't hash differently by where
//   or when it was made. Times go in as integer UTC milliseconds.

import { createHash } from 'node:crypto'

export class CanonicalJsonError extends Error {}

const LONE_SURROGATE = /[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/

function string(value: string): string {
  if (LONE_SURROGATE.test(value)) throw new CanonicalJsonError('A string holds a lone surrogate')
  return JSON.stringify(value)
}

export function canonicalJson(value: unknown): string {
  if (value === null || typeof value === 'boolean') return JSON.stringify(value)
  if (typeof value === 'string') return string(value)
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) throw new CanonicalJsonError(`Not a finite number: ${value}`)
    return JSON.stringify(value)
  }
  if (Array.isArray(value)) return `[${Array.from(value, (item) => canonicalJson(item ?? null)).join(',')}]` // holes too
  if (typeof value === 'object') {
    const proto = Object.getPrototypeOf(value) as unknown
    if (proto !== Object.prototype && proto !== null) {
      throw new CanonicalJsonError(`Only plain objects: got a ${value.constructor?.name ?? 'non-plain object'}`)
    }
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, item]) => item !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    return `{${entries.map(([key, item]) => `${string(key)}:${canonicalJson(item)}`).join(',')}}`
  }
  throw new CanonicalJsonError(`Can't encode a ${typeof value}`)
}

/** SHA-256 as lowercase hex, of a string's UTF-8 bytes or of raw bytes. */
export const sha256 = (data: string | Uint8Array) => createHash('sha256').update(data).digest('hex')
