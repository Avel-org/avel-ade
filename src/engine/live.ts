import type { Event, Session } from '@avel/engine-contract'

import type { EngineClient } from './client'
import { type EngineFailure, readFailure } from './errors'

// A session as the desk sees it, built from its log: the engine sends every event from the first, then each new one as
// it's written, and the desk folds them in by type (docs/data-model.md, the event table). Payloads are open records
// until each type's schema joins the contract, so every field is read defensively: a missing or odd field reads as
// absent, never as a crash.

/** What the driving agent last said it's doing (`agent.state`), in the presence's terms. */
export interface LiveAgent {
  state: 'working' | 'needs' | 'idle'
  text: string
}

export interface LiveView {
  session: Session
  /** every event received, oldest first, numbered from 0 with no gap */
  events: Event[]
  /** the newest event's hash: it vouches for the whole log */
  head: string | null
  mode: 'pair' | 'agent' | null
  agent: LiveAgent | null
  leaseLost: boolean
  /** an event's `prev` didn't match the event before it: the log the desk holds doesn't check */
  broken: boolean
}

export const startView = (session: Session): LiveView => ({
  session,
  events: [],
  head: null,
  mode: null,
  agent: null,
  leaseLost: session.state === 'lease_lost',
  broken: false,
})

const text = (p: Record<string, unknown>, key: string): string | null => {
  const v = p[key]
  return typeof v === 'string' && v.length > 0 ? v : null
}

/** The run's states (AGENT_RUN) as the presence shows them. */
const AGENT_STATE: Record<string, LiveAgent['state']> = {
  plan: 'working',
  working: 'working',
  command: 'working',
  needs: 'needs',
  live: 'idle',
  stopped: 'idle',
}

/**
 * The view with a batch of events folded in, in one pass (the list is copied once, not per event). Only the next event
 * in order, of this session, is taken: repeats, gaps and another session's events change nothing.
 */
export function applyEvents(view: LiveView, batch: readonly Event[]): LiveView {
  let next: LiveView | null = null
  for (const e of batch) {
    const cur: LiveView = next ?? view
    const last = cur.events.at(-1)
    if (e.sessionId !== view.session.id || e.seq !== (last ? last.seq + 1 : 0)) continue
    next ??= { ...view, events: view.events.slice() }
    next.events.push(e)
    next.head = e.hash
    next.broken = next.broken || e.prev !== (last?.hash ?? null)
    const p = e.payload
    switch (e.type) {
      case 'lease.taken':
      case 'lease.mode_changed': {
        const mode = text(p, 'mode')
        if (mode === 'pair' || mode === 'agent') next.mode = mode
        if (e.type === 'lease.taken') next.leaseLost = false
        break
      }
      case 'lease.lost':
        next.leaseLost = true
        break
      case 'agent.state': {
        const state = AGENT_STATE[text(p, 'state') ?? '']
        if (state) next.agent = { state, text: text(p, 'text') ?? '' }
        break
      }
      case 'run.stopped':
        next.agent = null
        break
    }
  }
  return next ?? view
}

export const applyEvent = (view: LiveView, e: Event): LiveView => applyEvents(view, [e])

/** One event in plain words, for the Log. */
export function describeEvent(e: Event): string {
  const p = e.payload
  const t = (key: string) => text(p, key)
  switch (e.type) {
    case 'lease.taken':
      return `Lease taken${t('mode') ? ` · ${t('mode') === 'agent' ? 'Agent drives' : 'Pair'}` : ''}`
    case 'lease.mode_changed':
      return `Mode changed to ${t('mode') === 'agent' ? 'Agent drives' : 'Pair'}`
    case 'lease.lost':
      return 'Lease lost'
    case 'run.started':
      return `Agent started${t('role') ? ` as ${t('role')}` : ''}`
    case 'agent.plan':
      return Array.isArray(p.steps) ? `Plan · ${p.steps.length} steps` : 'Plan'
    case 'agent.message':
      return [t('by') ?? (t('from') === 'person' ? 'You' : 'Agent'), t('text')].filter(Boolean).join(': ')
    case 'agent.tool':
      return [t('tool'), t('target'), t('detail')].filter(Boolean).join(' · ')
    case 'agent.state':
      return t('text') ?? t('state') ?? 'State'
    case 'suggestion.proposed':
      return `Suggested a change${t('path') ? ` to ${t('path')}` : ''}`
    default:
      return ''
  }
}

export type FollowStatus =
  { state: 'live' } | { state: 'reconnecting'; failure: EngineFailure } | { state: 'failed'; failure: EngineFailure }

/**
 * Whether to stop trying: only when the engine answered with one of the contract's codes and said retrying can't
 * help. Anything else (nothing answered, a dropped stream, an error the contract doesn't name) is the connection,
 * and is tried again.
 */
export const isFinal = (f: EngineFailure) => !f.retryable && f.code !== 'UNREACHABLE' && f.code !== 'UNKNOWN'

/** How long to wait before each reconnect: quick at first, then at most every 10 seconds. */
export const backoff = (tries: number) => Math.min(10_000, 500 * 2 ** Math.min(tries, 5))

/** How often to ask the engine which session is open, so one that opens or changes later is picked up. */
export const SESSION_POLL_MS = 5_000

const pause = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve) => {
    const timer = setTimeout(resolve, ms)
    signal.addEventListener('abort', () => (clearTimeout(timer), resolve()), { once: true })
  })

interface Timing {
  /** the wait before reconnect number `tries`; tests shorten it */
  delay?: (tries: number) => number
  poll?: number
}

/**
 * Follow a session's log from `fromSeq` until `signal` aborts (then the engine lets go of the stream). When the stream
 * drops, it subscribes again from the event after the last one it passed on, so nothing is missed or repeated; a gap
 * starts it over from there too. It stops only on a final failure (isFinal).
 */
export async function follow(
  client: EngineClient,
  sessionId: string,
  on: { event: (e: Event) => void; status: (s: FollowStatus) => void },
  signal: AbortSignal,
  options: Timing & { fromSeq?: number } = {},
): Promise<void> {
  const delay = options.delay ?? backoff
  let next = options.fromSeq ?? 0
  let tries = 0
  while (!signal.aborted) {
    try {
      const stream = await client.session.subscribe({ sessionId, fromSeq: next }, { signal })
      on.status({ state: 'live' })
      for await (const e of stream) {
        if (e.seq < next) continue
        if (e.seq > next) break
        on.event(e)
        next = e.seq + 1
        tries = 0
      }
    } catch (e) {
      if (signal.aborted) return
      const failure = readFailure(e)
      if (isFinal(failure)) {
        on.status({ state: 'failed', failure })
        return
      }
      on.status({ state: 'reconnecting', failure })
    }
    if (signal.aborted) return
    await pause(delay(tries++), signal)
  }
}

/**
 * Watch the engine's current session until `signal` aborts: ask which one is open (again every `poll`), follow it,
 * and switch when it changes, or when one opens after there was none. An engine that isn't answering yet (still
 * starting) is asked again with the same backoff.
 */
export async function watch(
  client: EngineClient,
  on: {
    session: (s: Session | null) => void
    event: (e: Event) => void
    status: (s: FollowStatus) => void
  },
  signal: AbortSignal,
  options: Timing = {},
): Promise<void> {
  const delay = options.delay ?? backoff
  const poll = options.poll ?? SESSION_POLL_MS
  let following: { id: string | null; stop: AbortController } | undefined
  let tries = 0
  try {
    while (!signal.aborted) {
      try {
        const s = await client.session.current(undefined, { signal })
        tries = 0
        const id = s?.id ?? null
        if (!following || following.id !== id) {
          following?.stop.abort()
          const stop = new AbortController()
          following = { id, stop }
          on.session(s)
          if (s) void follow(client, s.id, on, AbortSignal.any([signal, stop.signal]), options)
        }
        await pause(poll, signal)
      } catch (e) {
        if (signal.aborted) return
        const failure = readFailure(e)
        if (isFinal(failure)) {
          on.status({ state: 'failed', failure })
          return
        }
        on.status({ state: 'reconnecting', failure })
        await pause(delay(tries++), signal)
      }
    }
  } finally {
    following?.stop.abort()
  }
}
