// The session routes (Lesson 6, part B): the session, pages of its log, and the live stream the desk reads. The stream
// must deliver every event once, in order, including one written while it opens; carry on after a reconnect without a
// gap or a repeat; let go of everything when the client stops; and hand over events whose hash chain still checks.
import { type Contract, EVENT_ACTORS, EVENT_TYPES, SESSION_STATES } from '@avel/engine-contract'
import { createORPCClient, getEventMeta } from '@orpc/client'
import { RPCLink } from '@orpc/client/fetch'
import type { ContractRouterClient } from '@orpc/contract'
import { afterEach, describe, expect, it } from 'vitest'
import { seeded } from '../db/fixtures.ts'
import { eventActors, eventTypes, sessionStates } from '../db/values.ts'
import { createBus, type Bus } from '../kernel/bus.ts'
import { createLogger } from '../kernel/logger.ts'
import { append, eventHash, startSession } from '../modules/sessions/index.ts'
import { router } from './router.ts'
import { APP_ORIGINS, startServer, type RunningServer } from './server.ts'
import { fromWireEvent } from './wire.ts'

const TOKEN = 'c'.repeat(64)
const running: RunningServer[] = []
afterEach(async () => {
  for (const r of running.splice(0)) await r.close()
})

/** A bus that counts its waiters still waiting, to show a stopped stream lets go of its own. */
function countingBus(): { bus: Bus; waiting: () => number } {
  const inner = createBus()
  let waiting = 0
  return {
    waiting: () => waiting,
    bus: {
      notify: inner.notify,
      waiter(key, signal) {
        const w = inner.waiter(key, signal)
        waiting++
        void w.promise.then(() => waiting--)
        return w
      },
    },
  }
}

async function setup() {
  const s = seeded(':memory:', { session: false })
  const counted = countingBus()
  const ctx = { db: s.db, clock: s.clock, newId: s.newId, bus: counted.bus }
  const server = await startServer({
    apiToken: TOKEN,
    router,
    context: { ctx, version: '0.1.0', factoryToken: false },
    origins: APP_ORIGINS,
    log: createLogger(s.clock, () => {}),
  })
  running.push(server)
  const client: ContractRouterClient<Contract> = createORPCClient(
    new RPCLink({ url: `http://127.0.0.1:${server.port}/rpc`, headers: { authorization: `Bearer ${TOKEN}` } }),
  )
  const start = () => {
    const result = startSession(ctx, { leaseId: s.ids.lease, roomId: s.ids.room, baseCommit: 'abc1234' })
    if (!result.ok) throw new Error(result.error.message)
    return result.value.id
  }
  /** One agent message, in its own transaction, just over a second after the last (so times carry milliseconds). */
  const say = (sessionId: string, text: string) => {
    s.clock.advance(1001)
    const result = ctx.db.transact((tx) =>
      append(ctx, tx, sessionId, { type: 'agent.message', actor: 'agent', payload: { from: 'agent', text } }),
    )
    if (!result.ok) throw new Error(result.error.message)
    return result.value
  }
  return { client, start, say, waiting: counted.waiting }
}

/** Reads `count` events from a stream, then stops it. */
async function take<T>(stream: AsyncIterator<T> & { return?: () => unknown }, count: number): Promise<T[]> {
  const out: T[] = []
  while (out.length < count) {
    const next = await stream.next()
    if (next.done) break
    out.push(next.value)
  }
  await stream.return?.()
  return out
}

const settles = async (check: () => boolean) => {
  for (let i = 0; i < 100 && !check(); i++) await new Promise((r) => setTimeout(r, 10))
  return check()
}

describe('the session routes', () => {
  it("say there's no session until one starts, then show it with its times as instants", async () => {
    const { client, start } = await setup()
    expect(await client.session.current()).toBeNull()
    const id = start()
    const current = await client.session.current()
    expect(current).toMatchObject({ id, state: 'active', eventCount: 1, startedAt: '2026-12-19T12:00:00.000Z' })
    expect(await client.session.get({ sessionId: id })).toEqual(current)
    await expect(client.session.get({ sessionId: 'no-such-session' })).rejects.toMatchObject({
      code: 'NOT_FOUND',
      status: 404,
    })
  })

  it('page through the log, and refuse a page size out of range', async () => {
    const { client, start, say } = await setup()
    const id = start()
    for (const n of [1, 2, 3, 4]) say(id, `message ${n}`)
    const first = await client.session.log({ sessionId: id, limit: 3 })
    expect(first.events.map((e) => e.seq)).toEqual([0, 1, 2])
    expect(first.nextSeq).toBe(3)
    const rest = await client.session.log({ sessionId: id, fromSeq: 3 })
    expect(rest.events.map((e) => e.seq)).toEqual([3, 4])
    expect(rest.nextSeq).toBeNull()
    await expect(client.session.log({ sessionId: id, limit: 0 })).rejects.toMatchObject({ code: 'BAD_INPUT' })
    await expect(client.session.log({ sessionId: id, limit: 1001 })).rejects.toMatchObject({ code: 'BAD_INPUT' })
  })
})

describe('session.subscribe', () => {
  it('sends the log so far, then each new event as it is written, with a chain that still checks', async () => {
    const { client, start, say } = await setup()
    const id = start()
    say(id, 'before')
    const stream = await client.session.subscribe({ sessionId: id })
    const reading = take(stream, 4)
    await new Promise((r) => setTimeout(r, 20))
    say(id, 'after one')
    say(id, 'after two')
    const events = await reading
    expect(events.map((e) => e.seq)).toEqual([0, 1, 2, 3])
    expect(events.map((e) => e.payload.text)).toEqual([undefined, 'before', 'after one', 'after two'])
    for (const [i, event] of events.entries()) {
      const { hash, ...rest } = fromWireEvent(event)
      expect(eventHash(rest)).toBe(hash)
      expect(event.prev).toBe(i === 0 ? null : events[i - 1]!.hash)
      // its id on the stream is its seq, which a reconnecting client sends back as Last-Event-ID
      expect(getEventMeta(event)?.id).toBe(String(event.seq))
    }
  })

  it('delivers every event once and in order while events are written as it opens', async () => {
    const { client, start, say } = await setup()
    const id = start()
    const subscribing = client.session.subscribe({ sessionId: id })
    for (let n = 1; n <= 20; n++) say(id, `burst ${n}`)
    const stream = await subscribing
    const reading = take(stream, 41)
    for (let n = 21; n <= 40; n++) say(id, `burst ${n}`)
    expect((await reading).map((e) => e.seq)).toEqual(Array.from({ length: 41 }, (_, i) => i))
  })

  it('starts at fromSeq, and after Last-Event-ID on a reconnect: no gap, no repeat', async () => {
    const { client, start, say } = await setup()
    const id = start()
    for (const n of [1, 2, 3, 4, 5]) say(id, `m${n}`)
    expect((await take(await client.session.subscribe({ sessionId: id, fromSeq: 4 }), 2)).map((e) => e.seq)).toEqual([
      4, 5,
    ])
    const resumed = await client.session.subscribe({ sessionId: id, fromSeq: 0 }, { lastEventId: '2' })
    expect((await take(resumed, 3)).map((e) => e.seq)).toEqual([3, 4, 5])
    for (const lastEventId of ['x', '-1', '1e2']) {
      await expect(client.session.subscribe({ sessionId: id }, { lastEventId })).rejects.toMatchObject({
        code: 'BAD_INPUT',
      })
    }
  })

  it('answers an unknown session with NOT_FOUND, not an empty stream', async () => {
    const { client } = await setup()
    await expect(client.session.subscribe({ sessionId: 'no-such-session' })).rejects.toMatchObject({
      code: 'NOT_FOUND',
    })
  })

  it('lets go of its waiter when the client stops', async () => {
    const { client, start, waiting } = await setup()
    const id = start()
    const controller = new AbortController()
    const stream = await client.session.subscribe({ sessionId: id }, { signal: controller.signal })
    expect(await stream.next()).toMatchObject({ value: { seq: 0 } })
    // caught up: the next read waits on the bus
    void stream.next().catch(() => {})
    expect(await settles(() => waiting() === 1)).toBe(true)
    controller.abort()
    expect(await settles(() => waiting() === 0)).toBe(true)
  })
})

describe('the contract', () => {
  it("lists the same event types, actors and session states as the engine's database", () => {
    expect([...EVENT_TYPES]).toEqual([...eventTypes])
    expect([...EVENT_ACTORS]).toEqual([...eventActors])
    expect([...SESSION_STATES]).toEqual([...sessionStates])
  })
})
