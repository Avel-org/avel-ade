// RFC 8785 canonical JSON: the examples from the RFC itself, and the values it must refuse.

import { describe, expect, it } from 'vitest'
import { canonicalJson, CanonicalJsonError, sha256 } from './canonical-json.ts'

describe('canonical JSON (RFC 8785)', () => {
  it('matches the RFC example (§3.2.2)', () => {
    const input = JSON.parse(
      '{"numbers": [333333333.33333329, 1E30, 4.50, 2e-3, 0.000000000000000000000000001], "string": "\\u20ac$\\u000F\\u000aA\'\\u0042\\u0022\\u005c\\\\\\"\\/", "literals": [null, true, false]}',
    ) as unknown
    expect(canonicalJson(input)).toBe(
      '{"literals":[null,true,false],"numbers":[333333333.3333333,1e+30,4.5,0.002,1e-27],"string":"€$\\u000f\\nA\'B\\"\\\\\\\\\\"/"}',
    )
  })

  it('sorts keys by UTF-16 code units, as the RFC example does (§3.2.3)', () => {
    const input = {
      '\u20ac': 'Euro Sign',
      '\r': 'Carriage Return',
      '\ufb33': 'Hebrew Letter Dalet With Dagesh',
      '1': 'One',
      '\ud83d\ude00': 'Emoji: Grinning Face',
      '\u0080': 'Control',
      '\u00f6': 'Latin Small Letter O With Diaeresis',
    }
    expect(canonicalJson(input)).toBe(
      '{"\\r":"Carriage Return","1":"One","\u0080":"Control","ö":"Latin Small Letter O With Diaeresis","€":"Euro Sign","😀":"Emoji: Grinning Face","דּ":"Hebrew Letter Dalet With Dagesh"}',
    )
  })

  it('writes the same text whatever order the keys were made in', () => {
    expect(canonicalJson({ b: 1, a: { d: [3, { z: 1, y: 2 }], c: null } })).toBe(
      canonicalJson({ a: { c: null, d: [3, { y: 2, z: 1 }] }, b: 1 }),
    )
  })

  it('writes the holes in a sparse array as null, so the text is still JSON', () => {
    const sparse: number[] = []
    sparse[0] = 1
    sparse[2] = 2 // index 1 is a hole, not undefined
    const text = canonicalJson({ a: sparse })
    expect(text).toBe('{"a":[1,null,2]}')
    expect(JSON.parse(text)).toEqual({ a: [1, null, 2] })
  })

  it('leaves out undefined members, as JSON does, and writes undefined in an array as null', () => {
    expect(canonicalJson({ a: 1, b: undefined, c: [undefined] })).toBe('{"a":1,"c":[null]}')
  })

  it.each([
    ['a Date', { at: new Date(0) }],
    ['a Map', { m: new Map() }],
    ['NaN', { n: Number.NaN }],
    ['Infinity', { n: Number.POSITIVE_INFINITY }],
    ['a lone surrogate', { s: '\ud800' }],
    ['a lone surrogate in a key', { ['\udc00']: 1 }],
    ['a bigint', { n: 1n }],
    ['a function', { f: () => 1 }],
  ])('refuses %s, which could hash differently from one place to another', (_, value) => {
    expect(() => canonicalJson(value)).toThrow(CanonicalJsonError)
  })
})

describe('hashing', () => {
  it('hashes bytes and text alike', () => {
    expect(sha256(new TextEncoder().encode('abc'))).toBe(sha256('abc'))
    expect(sha256('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad')
  })
})
