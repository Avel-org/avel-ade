import { act, renderHook } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'

import {
  BODIES,
  characterFrom,
  characterOf,
  COLOURS,
  EYES,
  reloadCharacters,
  setCharacter,
  TOPS,
  useCharacter,
} from './character'

afterEach(() => {
  localStorage.clear()
  reloadCharacters()
})

it('gives every name a character, the same one every time', () => {
  for (const name of ['Ana', 'Iyo', 'Qwen Code', 'x', '']) {
    const c = characterFrom(name)
    expect(characterFrom(name)).toEqual(c)
    expect(BODIES).toContain(c.body)
    expect(EYES).toContain(c.eyes)
    expect(TOPS).toContain(c.top)
    expect(c.colour).toBeLessThan(COLOURS.length)
  }
  // and names differ: 20 names shouldn't all land on one character
  const seen = new Set(Array.from({ length: 20 }, (_, i) => JSON.stringify(characterFrom(`agent ${i}`))))
  expect(seen.size).toBeGreaterThan(5)
})

it('keeps a chosen character, and goes back to the default on reset', () => {
  const { result } = renderHook(() => useCharacter('Ana'))
  const mine = { body: 'hex', eyes: 'one', top: 'fin', colour: 2 } as const
  act(() => setCharacter('Ana', mine))
  expect(result.current).toEqual(mine)
  expect(JSON.parse(localStorage.getItem('avel.ade.characters') ?? '{}')).toEqual({ Ana: mine })
  act(() => setCharacter('Ana', undefined))
  expect(result.current).toEqual(characterFrom('Ana'))
})

it('ignores a saved character it doesn’t understand', () => {
  localStorage.setItem(
    'avel.ade.characters',
    JSON.stringify({
      Ana: { body: 'cube', eyes: 'one', top: 'fin', colour: 1 },
      Bo: { body: 'key', eyes: 'one', top: 'fin', colour: 9 },
    }),
  )
  reloadCharacters()
  expect(characterOf('Ana')).toEqual(characterFrom('Ana'))
  expect(characterOf('Bo')).toEqual(characterFrom('Bo'))
  localStorage.setItem('avel.ade.characters', 'not json')
  reloadCharacters()
  expect(characterOf('Ana')).toEqual(characterFrom('Ana'))
})
