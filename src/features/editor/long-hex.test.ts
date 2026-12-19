import { expect, it } from 'vitest'

import { longHex } from './long-hex'

it('gives Monaco the long form of a colour the build shortened', () => {
  expect(longHex(' #fff')).toBe('#ffffff')
  expect(longHex('#1aB')).toBe('#11aaBB')
  expect(longHex('#eceef1')).toBe('#eceef1')
  expect(longHex('')).toBe('')
})
