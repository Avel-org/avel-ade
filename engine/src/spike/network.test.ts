// A remote agent, reached over the network: the link drops, stays down, or goes silent while both ends stay up. The
// agent never dies here; only the connection does. Every test runs a real fake agent behind a real TCP proxy.

import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanUp, expectRecoveredTurn, ofType, PROMPT, said, setupRemote, TURN, withStep } from './harness.ts'

vi.setConfig({ testTimeout: 30_000 })
afterEach(cleanUp)

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
const isEdit = (update: { sessionUpdate: string; title?: string | null }) =>
  update.sessionUpdate === 'tool_call' && Boolean(update.title?.startsWith('Edit'))

describe('when the network drops mid-turn and comes straight back', () => {
  for (const [sessions, how] of [
    ['resume', 'resume'],
    ['load', 'load'],
    ['none', 'recap'],
  ] as const) {
    it(`reconnects to the same agent and finishes the turn once, by ${how}`, async () => {
      let dropped = false
      const t = await setupRemote(
        // a pause after the edit, so the drop lands with the turn half done
        { sessions, script: { [PROMPT]: withStep(4, { sleep: 300 }) } },
        {
          onUpdate: (update) => {
            if (!dropped && isEdit(update)) {
              dropped = true
              t.proxy.cut()
            }
          },
        },
      )
      await t.run.start()
      await expect(t.run.prompt(PROMPT)).resolves.toBe('end_turn')
      expect(dropped).toBe(true)
      expectRecoveredTurn(t, how, 'network_dropped')
      expect(t.agentProcess.exitCode).toBeNull() // the agent itself was never touched
    })
  }
})

describe('when the network stays down for a while', () => {
  it('keeps trying, further apart each time, and carries on once it is back', async () => {
    let dropped = false
    const t = await setupRemote(
      { sessions: 'resume', script: { [PROMPT]: withStep(4, { sleep: 300 }) } },
      {
        retryDelaysMs: [50, 100, 200, 400],
        maxRecoveries: 10,
        onUpdate: (update) => {
          if (!dropped && isEdit(update)) {
            dropped = true
            void t.proxy.down().then(() => wait(800).then(t.proxy.up))
          }
        },
      },
    )
    await t.run.start()
    await expect(t.run.prompt(PROMPT)).resolves.toBe('end_turn')
    expectRecoveredTurn(t, 'resume', 'network_dropped')
    expect(ofType(t.log(), 'run.recovered')[0]!.payload.tries).toBeGreaterThan(2)
  })

  it('stops the run as failed when it never comes back, and says so', async () => {
    const t = await setupRemote(
      { sessions: 'resume', script: { [PROMPT]: withStep(4, { sleep: 300 }) } },
      {
        retryDelaysMs: [30],
        maxRecoveries: 3,
        onUpdate: (update) => {
          if (isEdit(update)) void t.proxy.down()
        },
      },
    )
    await t.run.start()
    await expect(t.run.prompt(PROMPT)).rejects.toThrow(/couldn't be brought back after network_dropped/)
    expect(t.log().at(-1)).toMatchObject({
      type: 'run.stopped',
      payload: { reason: 'failed', after: 'network_dropped' },
    })
    expect(t.commands()).toMatchObject([{ state: 'failed' }])
  })
})

describe('when the link goes silent but stays open', () => {
  // Neither end notices a silent link, so the agent finishes its turn talking to nobody. A load replays what it said;
  // a resume can't (see the known gap below).
  it('takes the silence as a stall, drops the link itself, and reconnects once it carries again', async () => {
    let frozen = false
    const t = await setupRemote(
      { sessions: 'load', script: { [PROMPT]: withStep(4, { sleep: 100 }) } },
      {
        stallMs: 1000,
        stepTimeoutMs: 1500, // a reconnect through the frozen link never answers either: that try must time out
        retryDelaysMs: [100],
        maxRecoveries: 10,
        onUpdate: (update) => {
          if (!frozen && isEdit(update)) {
            frozen = true
            t.proxy.freeze()
            setTimeout(t.proxy.thaw, 3000)
          }
        },
      },
    )
    await t.run.start()
    await expect(t.run.prompt(PROMPT)).resolves.toBe('end_turn')
    expectRecoveredTurn(t, 'load', 'agent_stalled')
  })
})

describe('when the agent keeps working while the network is down', () => {
  it('logs what it said meanwhile from the load replay, once', async () => {
    let dropped = false
    const t = await setupRemote(
      { sessions: 'load', whenDisconnected: 'carry_on', script: { [PROMPT]: withStep(4, { sleep: 100 }) } },
      {
        retryDelaysMs: [100, 200, 400],
        maxRecoveries: 10,
        onUpdate: (update) => {
          if (!dropped && isEdit(update)) {
            dropped = true
            // down for longer than the rest of the turn takes: the agent finishes it with nobody listening
            void t.proxy.down().then(() => wait(1500).then(t.proxy.up))
          }
        },
      },
    )
    await t.run.start()
    await expect(t.run.prompt(PROMPT)).resolves.toBe('end_turn')
    expectRecoveredTurn(t, 'load', 'network_dropped')
    expect(said(t.log()).at(-1)).toBe('Fixed, and the tests pass.')
  })

  it('cannot see what it said meanwhile after a resume: the protocol has no way to ask (a known gap)', async () => {
    let dropped = false
    const t = await setupRemote(
      { sessions: 'resume', whenDisconnected: 'carry_on', script: { [PROMPT]: withStep(4, { sleep: 100 }) } },
      {
        retryDelaysMs: [100, 200, 400],
        maxRecoveries: 10,
        onUpdate: (update) => {
          if (!dropped && isEdit(update)) {
            dropped = true
            void t.proxy.down().then(() => wait(1500).then(t.proxy.up))
          }
        },
      },
    )
    await t.run.start()
    await expect(t.run.prompt(PROMPT)).resolves.toBe('end_turn')
    // The turn is finished and nothing is logged twice, but its last words never reached the log.
    expect(t.commands()).toMatchObject([{ state: 'done' }])
    expect(said(t.log())).not.toContain('Fixed, and the tests pass.')
  })
})

describe('a remote agent, on a good day', () => {
  it('works over the network like a local one', async () => {
    const t = await setupRemote({ sessions: 'resume', script: { [PROMPT]: TURN } })
    await t.run.start()
    await expect(t.run.prompt(PROMPT)).resolves.toBe('end_turn')
    expect(said(t.log())).toEqual(['Rounding is off by one cent.', 'Fixed, and the tests pass.'])
    expect(ofType(t.log(), 'run.interrupted')).toEqual([])
  })
})
