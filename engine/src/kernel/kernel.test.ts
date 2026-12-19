import { expect, it } from 'vitest'
import { testClock } from './clock.ts'
import { idMaker, parseId } from './ids.ts'
import { createLogger, REDACTED } from './logger.ts'
import { assertNever } from './result.ts'

it('makes UUIDv7 ids that sort by creation time, many in one millisecond', () => {
  const clock = testClock()
  const newId = idMaker(clock)
  const ids: string[] = []
  for (let i = 0; i < 5000; i++) ids.push(newId()) // more than the 4096 a millisecond's counter holds
  clock.advance(1)
  ids.push(newId())
  clock.set(clock.now() - 10) // the system clock steps back
  ids.push(newId())

  expect(ids.every((id) => parseId(id) === id)).toBe(true)
  expect(new Set(ids).size).toBe(ids.length)
  expect([...ids].sort()).toEqual(ids)
})

it('puts the time in the id, from the clock it was given', () => {
  const clock = testClock(Date.UTC(2026, 11, 19))
  const id = idMaker(clock)()
  expect(Number.parseInt(id.replace(/-/g, '').slice(0, 12), 16)).toBe(Date.UTC(2026, 11, 19))
})

it('refuses text that is not a UUIDv7', () => {
  expect(parseId('not-an-id')).toBeUndefined()
  expect(parseId('2f1b7c1e-8a3b-4c5d-9e6f-0a1b2c3d4e5f')).toBeUndefined() // a v4
})

it('redacts anything that looks like a secret, at any depth', () => {
  const lines: string[] = []
  const log = createLogger(testClock(), (line) => lines.push(line))
  log.info('signed in', {
    device: 'demo',
    factoryToken: 'abc',
    nested: { headers: { Authorization: 'Bearer abc' } },
    list: [{ password: 'x' }],
  })
  const entry = JSON.parse(lines[0]!)
  expect(entry).toMatchObject({ level: 'info', message: 'signed in', device: 'demo', factoryToken: REDACTED })
  expect(entry.nested.headers.Authorization).toBe(REDACTED)
  expect(entry.list[0].password).toBe(REDACTED)
  expect(lines[0]).not.toContain('abc')
})

it('fails loudly on a state nobody handled', () => {
  expect(() => assertNever('new-state' as never)).toThrow(/Unhandled value/)
})
