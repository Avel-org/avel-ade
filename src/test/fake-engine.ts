// A stand-in engine for tests: the real contract (@avel/engine-contract) and oRPC's real wire format, served through
// `fetch` with no network. It checks the token as the engine does, holds one session and its log, streams new events
// as a test pushes them, and can drop every open stream to test reconnecting. Demo data only.
import { contract, CONTRACT_VERSION, type Event, type Session } from '@avel/engine-contract'
import { implement } from '@orpc/server'
import { RPCHandler } from '@orpc/server/fetch'

export const TOKEN = 't0k'

type Health = { engine: 'avel-engine'; version: string; contract: string; factoryToken: boolean }

export const SESSION: Session = {
  id: 'ses-demo',
  leaseId: 'lease-demo',
  roomId: 'room-demo',
  baseCommit: '3f2c91e',
  state: 'active',
  eventCount: 0,
  headHash: null,
  startedAt: '2026-12-20T10:00:00.000Z',
  endedAt: null,
}

/** The events of a log, chained: each `prev` is the hash before it. */
export function chain(
  items: { type: Event['type']; actor?: Event['actor']; payload?: Record<string, unknown> }[],
  from = 0,
  prev: string | null = from === 0 ? null : `h${from - 1}`,
): Event[] {
  return items.map((it, i) => {
    const seq = from + i
    const e: Event = {
      sessionId: SESSION.id,
      seq,
      id: `ev-${seq}`,
      type: it.type,
      actor: it.actor ?? 'agent',
      prev,
      hash: `h${seq}`,
      payload: it.payload ?? {},
      at: new Date(Date.UTC(2026, 11, 20, 10, 0, seq)).toISOString(),
    }
    prev = e.hash
    return e
  })
}

export function fakeEngine(options: { health?: Partial<Health>; session?: Session | null; events?: Event[] } = {}) {
  const events = [...(options.events ?? [])]
  let session = options.session === undefined ? SESSION : options.session
  let generation = 0
  let wake = () => {}
  const changed = () => new Promise<void>((r) => (wake = r))
  let tick = changed()
  const notify = () => {
    const w = wake
    tick = changed()
    w()
  }
  const subscribes: number[] = []
  let failNext = 0
  let downFor = 0

  const os = implement(contract)
  const notFound = (errors: { NOT_FOUND: (o: { data: { retryable: boolean } }) => Error }) =>
    errors.NOT_FOUND({ data: { retryable: false } })
  const router = os.router({
    engine: {
      health: os.engine.health.handler(() => ({
        engine: 'avel-engine' as const,
        version: '0.2.0',
        contract: CONTRACT_VERSION,
        factoryToken: false,
        ...options.health,
      })),
    },
    session: {
      current: os.session.current.handler(() => session),
      get: os.session.get.handler(({ input, errors }) => {
        if (!session || input.sessionId !== session.id) throw notFound(errors)
        return session
      }),
      log: os.session.log.handler(({ input, errors }) => {
        if (!session || input.sessionId !== session.id) throw notFound(errors)
        const from = input.fromSeq ?? 0
        const page = events.slice(from, from + (input.limit ?? 200))
        const nextSeq = from + page.length < events.length ? from + page.length : null
        return { events: page, nextSeq }
      }),
      subscribe: os.session.subscribe.handler(async function* ({ input, errors, signal }) {
        if (!session || input.sessionId !== session.id) throw notFound(errors)
        subscribes.push(input.fromSeq ?? 0)
        if (failNext > 0) {
          failNext--
          throw new Error('the stream broke') // not a contract error: reaches the client as a bare 500
        }
        const mine = generation
        let next = input.fromSeq ?? 0
        while (!signal?.aborted && mine === generation) {
          while (next < events.length) yield events[next++]!
          await tick
        }
      }),
    },
  })
  const handler = new RPCHandler(router)
  const fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    if (downFor > 0) {
      downFor--
      throw new TypeError('Failed to fetch') // nothing listening on the port yet
    }
    const req = input instanceof Request ? input : new Request(input, init)
    if (req.headers.get('authorization') !== `Bearer ${TOKEN}`) return new Response(null, { status: 401 })
    const { matched, response } = await handler.handle(req, { prefix: '/rpc' })
    return matched ? response : new Response(null, { status: 404 })
  }) as typeof globalThis.fetch

  return {
    fetch,
    /** where each subscription asked to start */
    subscribes,
    /** write events to the log; open streams send them */
    push(...more: Event[]) {
      events.push(...more)
      notify()
    },
    /** end every open stream, as a dropped connection would */
    drop() {
      generation++
      notify()
    },
    /** open another session (or none), as the factory granting or ending a lease would */
    open(next: Session | null, log: Event[] = []) {
      session = next
      events.splice(0, events.length, ...log)
      generation++
      notify()
    },
    /** fail the next `n` subscriptions with an error the contract doesn't name */
    breakStreams(n: number) {
      failNext = n
    },
    /** answer nothing for the next `n` requests, as an engine still starting would */
    down(n: number) {
      downFor = n
    },
  }
}
