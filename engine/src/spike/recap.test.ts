// The recap a new session gets: kept under its budget however long the run was, and still carrying what matters.
// The first group builds recaps from made-up logs; the second runs them past a fake agent that refuses long prompts.

import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { FakeStep } from '../testing/fake-agent-config.ts'
import { cleanUp, FIXED, ofType, PROMPT, setup, withStep } from './harness.ts'
import { firstBrokenLink, type StoredEvent } from './log.ts'
import { buildRecap, RECAP_HEADER } from './recap.ts'

vi.setConfig({ testTimeout: 30_000 })
afterEach(cleanUp)

const RUN = 'run-1'
let seq = 0
const event = (type: string, payload: Record<string, unknown>, runId = RUN): StoredEvent =>
  ({
    sessionId: 's',
    seq: seq++,
    id: `e${seq}`,
    type,
    actor: 'agent',
    prev: null,
    hash: '',
    payload: { runId, ...payload },
    at: 0,
  }) as StoredEvent
const message = (from: string, text: string, runId = RUN) => event('agent.message', { from, text }, runId)

/** A run's log: the task, a plan, an edit, then `turns` exchanges of `size` characters each. */
function history(turns: number, size = 100): StoredEvent[] {
  const events = [
    message('person', 'Fix the refund rounding'),
    event('agent.plan', { entries: [{ content: 'Fix the rounding', status: 'in_progress' }] }),
    event('agent.tool', { kind: 'write', path: 'src/refunds.ts' }),
  ]
  for (let i = 1; i <= turns; i++) {
    events.push(
      message('person', `Question ${i} ${'q'.repeat(size)}`),
      message('agent', `Answer ${i} ${'a'.repeat(size)}`),
    )
  }
  return events
}

describe('building a recap', () => {
  it('carries the whole conversation when it fits', () => {
    const recap = buildRecap(history(3), RUN, 32_000)
    expect(recap.text.startsWith(RECAP_HEADER)).toBe(true)
    expect(recap.text).toContain('The task: Fix the refund rounding')
    expect(recap.text).toContain('- [in_progress] Fix the rounding')
    expect(recap.text).toContain('Files you changed: src/refunds.ts')
    expect(recap).toMatchObject({ kept: 7, leftOut: 0 })
    expect(recap.text).not.toContain('left out')
  })

  it('stays under its budget for a long run, keeping the task and the latest messages', () => {
    const recap = buildRecap(history(500), RUN, 4000)
    expect(recap.text.length).toBeLessThanOrEqual(4000)
    expect(recap.text).toContain('The task: Fix the refund rounding')
    expect(recap.text).toContain('Files you changed: src/refunds.ts')
    expect(recap.text).toContain('Answer 500 ')
    expect(recap.text).not.toContain('Answer 1 ')
    expect(recap.leftOut).toBeGreaterThan(900)
    expect(recap.text).toContain(`${recap.leftOut} earlier left out`)
  })

  it('cuts one huge message rather than leaving out everything before it', () => {
    const events = [...history(3), message('agent', 'x'.repeat(100_000))]
    const recap = buildRecap(events, RUN, 4000)
    expect(recap.text.length).toBeLessThanOrEqual(4000)
    expect(recap.text).toContain('[…cut]')
    expect(recap.text).toContain('Answer 3 ')
  })

  it('cuts a huge task, so the conversation still has room', () => {
    const events = [message('person', `Fix this: ${'t'.repeat(100_000)}`), message('agent', 'On it.')]
    const recap = buildRecap(events, RUN, 4000)
    expect(recap.text.length).toBeLessThanOrEqual(4000)
    expect(recap.text).toContain('agent: On it.')
  })

  it('takes only its own run', () => {
    const events = [...history(1), message('agent', 'from another run', 'run-2')]
    expect(buildRecap(events, RUN, 32_000).text).not.toContain('from another run')
  })

  it('still starts as a recap with a tiny budget', () => {
    const recap = buildRecap(history(50), RUN, 300)
    expect(recap.text.length).toBeLessThanOrEqual(300)
    expect(recap.text.startsWith('Recap:')).toBe(true)
  })
})

describe('sending a recap to an agent with a limit', () => {
  // A long conversation first: 25 earlier exchanges of about 400 characters, then the turn that crashes.
  const earlier: Record<string, FakeStep[]> = {}
  for (let i = 1; i <= 25; i++) earlier[`Question ${i}`] = [{ say: `Answer ${i}: ${'a'.repeat(400)}` }]
  const script = { ...earlier, [PROMPT]: withStep(4, { crash: 'exit' }) }

  async function longRunThenCrash(t: ReturnType<typeof setup>) {
    await t.run.start()
    for (const question of Object.keys(earlier)) await t.run.prompt(question)
    await t.run.prompt(PROMPT)
  }
  const recapOf = (t: ReturnType<typeof setup>) =>
    ofType(t.log(), 'agent.message').find((e) => e.payload.kind === 'recap')?.payload

  it('fits the recap to its budget, and the agent takes it', async () => {
    const t = setup({ sessions: 'none', maxPromptChars: 3000, script }, { recapBudget: 3000 })
    await longRunThenCrash(t)
    expect(recapOf(t)).toMatchObject({ shrunk: 0, leftOut: expect.any(Number) })
    expect(recapOf(t)!.chars).toBeLessThanOrEqual(3000)
    expect(recapOf(t)!.leftOut).toBeGreaterThan(0)
  })

  it('shrinks it when the agent refuses it as too long', async () => {
    const t = setup({ sessions: 'none', maxPromptChars: 2500, script }, { recapBudget: 8000 })
    await longRunThenCrash(t)
    expect(recapOf(t)).toMatchObject({ shrunk: 2 })
    expect(recapOf(t)!.chars).toBeLessThanOrEqual(2500)
    // and the interrupted turn still finishes once, its edit made once, the chain whole
    expect(t.commands().at(-1)).toMatchObject({ state: 'done', attempts: 2 })
    expect(readFileSync(join(t.cwd, 'src', 'refunds.ts'), 'utf8')).toBe(FIXED)
    expect(ofType(t.log(), 'agent.tool').filter((e) => e.payload.kind === 'write')).toHaveLength(1)
    expect(firstBrokenLink(t.log())).toBeNull()
  })

  it('gives up cleanly when no recap is small enough', async () => {
    const t = setup({ sessions: 'none', maxPromptChars: 200, script }, { recapBudget: 8000, maxRecoveries: 2 })
    await t.run.start()
    for (const question of Object.keys(earlier)) await t.run.prompt(question)
    await expect(t.run.prompt(PROMPT)).rejects.toThrow(/couldn't be brought back/)
    expect(t.log().at(-1)).toMatchObject({ type: 'run.stopped', payload: { reason: 'failed' } })
  })
})
