import { expect, it } from 'vitest'

import { factorySign, tamper } from './demo-factory'

import { canonical, checkReceipt } from './proof'

it('writes canonical JSON with sorted keys and no spaces', () => {
  expect(canonical({ b: 1, a: { d: [2, { f: 1, e: 0 }], c: 'x' } })).toBe('{"a":{"c":"x","d":[2,{"e":0,"f":1}]},"b":1}')
})

it('checks a signed receipt and refuses a tampered copy', async () => {
  const { signed, publicKey } = await factorySign()
  expect(await checkReceipt(signed, publicKey)).toEqual({ digest: true, signature: true, ok: true })
  expect(await checkReceipt(tamper(signed), publicKey)).toEqual({ digest: false, signature: false, ok: false })
})
