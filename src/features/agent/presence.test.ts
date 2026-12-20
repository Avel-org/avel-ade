import { expect, it } from 'vitest'

import { presenceOf } from './presence'
import type { AgentRun } from './use-agent-run'

const run = (r: Partial<AgentRun> = {}): AgentRun => ({ steps: [], choice: null, paused: false, finished: false, ...r })
const base = {
  mode: 'pair' as const,
  run: run(),
  preflight: { state: 'idle' as const, passed: false },
  sugg: 'open' as const,
  driver: 'Iyo',
}

it('waits on you only for a decision or a suggestion', () => {
  expect(presenceOf({ ...base, mode: 'agent' }).state).toBe('needs')
  expect(presenceOf(base)).toEqual({ state: 'needs', text: 'Waiting on you · Iyo’s suggestion in window.ts' })
  expect(presenceOf({ ...base, sugg: 'accepted' }).state).toBe('idle')
})

it('is green only for a pass, and says it is not verified', () => {
  const p = presenceOf({ ...base, sugg: 'accepted', preflight: { state: 'done', passed: true } })
  expect(p).toEqual({ state: 'done', text: 'Pre-flight passed (not verified)' })
  expect(presenceOf({ ...base, mode: 'agent', run: run({ choice: 'safe', finished: true }) }).state).toBe('idle')
})

it('pauses, works and follows the demo states', () => {
  expect(presenceOf({ ...base, mode: 'agent', run: run({ paused: true }) }).state).toBe('paused')
  expect(presenceOf({ ...base, mode: 'agent', run: run({ choice: 'safe' }) }).text).toBe('Iyo is editing window.ts')
  expect(presenceOf({ ...base, demo: 'lease-lost' }).state).toBe('paused')
  expect(presenceOf({ ...base, demo: 'recovering' }).state).toBe('working')
})
