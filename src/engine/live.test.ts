import type { Event, Session } from '@avel/engine-contract'
import { describe, expect, it } from 'vitest'

import { chain, fakeEngine, SESSION, TOKEN } from '@/test/fake-engine'

import { createEngineClient } from './client'
import { applyEvent, applyEvents, describeEvent, follow, type FollowStatus, startView, watch } from './live'

const fold = (events: Event[]) => events.reduce(applyEvent, startView(SESSION))

const DEMO = chain([
  { type: 'lease.taken', actor: 'factory', payload: { leaseId: 'lease-demo', mode: 'pair', fencingToken: 1 } },
  { type: 'run.started', actor: 'engine', payload: { runId: 'r1', profileId: 'demo-iyo', role: 'driver' } },
  { type: 'agent.message', actor: 'person', payload: { runId: 'r1', from: 'person', by: 'u1', text: 'Why?' } },
  { type: 'agent.tool', payload: { runId: 'r1', tool: 'run', target: 'pnpm test refunds', detail: '1 failed' } },
  { type: 'agent.state', payload: { runId: 'r1', state: 'needs', text: 'Waiting for you to take the change' } },
])

describe('a session, folded from its log', () => {
  it('reads the mode, what the agent is doing, and the head', () => {
    const v = fold(DEMO)
    expect(v.mode).toBe('pair')
    expect(v.agent).toEqual({ state: 'needs', text: 'Waiting for you to take the change' })
    expect(v.head).toBe('h4')
    expect(v.broken).toBe(false)
    const moved = fold([...DEMO, ...chain([{ type: 'agent.state', payload: { state: 'command' } }], 5)])
    expect(moved.agent).toEqual({ state: 'working', text: '' })
  })

  it('takes only the next event in order: a repeat or a skipped one changes nothing', () => {
    const v = fold(DEMO)
    expect(applyEvent(v, DEMO[2]!)).toBe(v)
    expect(applyEvent(v, chain([{ type: 'lease.lost' }], 9)[0]!)).toBe(v)
  })

  it('says the log doesn’t check when an event isn’t chained to the one before', () => {
    const [bad] = chain([{ type: 'agent.state' }], 5, 'not-h4')
    expect(applyEvent(fold(DEMO), bad!).broken).toBe(true)
  })

  it('reads an odd payload as absent, never as a crash', () => {
    const odd = chain([
      { type: 'lease.taken', payload: { mode: 7 } },
      { type: 'agent.state', payload: { state: 'dancing', text: null } },
      { type: 'agent.message', payload: {} },
    ])
    const v = fold(odd)
    expect([v.mode, v.agent]).toEqual([null, null])
    expect(odd.map(describeEvent)).toEqual(['Lease taken', 'dancing', 'Agent'])
  })

  it('folds a batch in one pass, the same as one at a time, and ignores another session’s events', () => {
    const other = { ...DEMO[0]!, sessionId: 'ses-other' }
    expect(applyEvents(startView(SESSION), [other, ...DEMO, DEMO[1]!])).toEqual(fold(DEMO))
    const v = fold(DEMO)
    expect(applyEvents(v, [])).toBe(v)
  })

  it('says each event plainly for the Log', () => {
    expect(DEMO.map(describeEvent)).toEqual([
      'Lease taken · Pair',
      'Agent started as driver',
      'u1: Why?',
      'run · pnpm test refunds · 1 failed',
      'Waiting for you to take the change',
    ])
  })
})

/** Run `follow` against the fake engine until `until` holds. */
async function following(engine: ReturnType<typeof fakeEngine>, until: (got: Event[]) => boolean, act?: () => void) {
  const client = createEngineClient({ port: 1, token: TOKEN }, engine.fetch)
  const got: Event[] = []
  const statuses: FollowStatus[] = []
  const stop = new AbortController()
  const done = new Promise<void>((resolve) => {
    void follow(
      client,
      SESSION.id,
      {
        event: (e) => {
          got.push(e)
          if (got.length === 3) act?.()
          if (until(got)) resolve()
        },
        status: (s) => statuses.push(s),
      },
      stop.signal,
      { delay: () => 0 },
    )
  })
  await done
  stop.abort()
  return { got, statuses }
}

describe('following a session live', () => {
  it('sends the log from the first event, then each new one as it’s written', async () => {
    const engine = fakeEngine({ events: DEMO.slice(0, 3) })
    const { got } = await following(
      engine,
      (g) => g.length === 5,
      () => engine.push(...DEMO.slice(3)),
    )
    expect(got.map((e) => e.seq)).toEqual([0, 1, 2, 3, 4])
  })

  it('picks up after the last event it had when the stream drops: no gap, no repeat', async () => {
    const engine = fakeEngine({ events: DEMO.slice(0, 3) })
    const { got, statuses } = await following(
      engine,
      (g) => g.length === 5,
      () => {
        engine.drop()
        engine.push(...DEMO.slice(3))
      },
    )
    expect(got.map((e) => e.seq)).toEqual([0, 1, 2, 3, 4])
    expect(engine.subscribes).toEqual([0, 3])
    expect(statuses.every((s) => s.state === 'live')).toBe(true)
  })

  it('stops, and says why, when trying again can’t help', async () => {
    const client = createEngineClient({ port: 1, token: TOKEN }, fakeEngine().fetch)
    const statuses: FollowStatus[] = []
    await follow(
      client,
      'no-such-session',
      { event: () => {}, status: (s) => statuses.push(s) },
      new AbortController().signal,
    )
    // the stream opens before the engine's answer arrives, so it may say live first; it ends failed, and stops
    expect(statuses.at(-1)).toEqual({
      state: 'failed',
      failure: expect.objectContaining({ code: 'NOT_FOUND', retryable: false }),
    })
  })

  it('keeps trying through an error the contract doesn’t name: a broken stream is the connection', async () => {
    const engine = fakeEngine({ events: DEMO })
    engine.breakStreams(2)
    const { got, statuses } = await following(engine, (g) => g.length === 5)
    expect(got.map((e) => e.seq)).toEqual([0, 1, 2, 3, 4])
    expect(statuses.filter((s) => s.state === 'reconnecting')).toHaveLength(2)
  })
})

describe('watching the engine’s current session', () => {
  async function watching(engine: ReturnType<typeof fakeEngine>, until: (seen: (Session | null | Event)[]) => boolean) {
    const client = createEngineClient({ port: 1, token: TOKEN }, engine.fetch)
    const seen: (Session | null | Event)[] = []
    const stop = new AbortController()
    await new Promise<void>((resolve) => {
      const check = () => until(seen) && resolve()
      void watch(
        client,
        {
          session: (s) => (seen.push(s), check()),
          event: (e) => (seen.push(e), check()),
          status: () => {},
        },
        stop.signal,
        { delay: () => 0, poll: 5 },
      )
    })
    stop.abort()
    return seen
  }
  const label = (x: Session | null | Event) => (x === null ? 'none' : 'seq' in x ? `${x.sessionId}#${x.seq}` : x.id)

  it('waits out an engine that isn’t answering yet, then follows the session it finds', async () => {
    const engine = fakeEngine({ events: DEMO.slice(0, 2) })
    engine.down(3)
    const seen = await watching(engine, (s) => s.length === 3)
    expect(seen.map(label)).toEqual(['ses-demo', 'ses-demo#0', 'ses-demo#1'])
  })

  it('picks up a session that opens later, and switches when another replaces it', async () => {
    const engine = fakeEngine({ session: null })
    const next = { ...SESSION, id: 'ses-next' }
    const seen = await watching(engine, (s) => {
      if (s.length === 1) engine.open(SESSION, DEMO.slice(0, 1))
      if (s.length === 3)
        engine.open(
          next,
          chain([{ type: 'lease.taken' }]).map((e) => ({ ...e, sessionId: next.id })),
        )
      return s.length === 5
    })
    expect(seen.map(label)).toEqual(['none', 'ses-demo', 'ses-demo#0', 'ses-next', 'ses-next#0'])
  })
})
