// The session and its log, as the UI reads them (backend-modules.md → sessions). Times are UTC instants (ISO 8601, with
// milliseconds); the engine stores the same instants as integer milliseconds, so nothing is lost on the way.
import { eventIterator } from '@orpc/contract'
import * as z from 'zod/mini'
import { base } from './base.ts'

/** The event types the log can hold. The engine's database has the same list; a test keeps the two equal. */
export const EVENT_TYPES = [
  'session.started',
  'session.resumed',
  'session.ended',
  'lease.taken',
  'lease.mode_changed',
  'lease.lost',
  'lease.handed_back',
  'run.started',
  'run.paused',
  'run.resumed',
  'run.interrupted',
  'run.recovered',
  'run.stopped',
  'agent.state',
  'agent.plan',
  'agent.message',
  'agent.tool',
  'agent.usage',
  'person.edit',
  'person.command',
  'suggestion.proposed',
  'suggestion.resolved',
  'decision.raised',
  'decision.answered',
  'decision.expired',
  'boundary.refused',
  'boundary.kept',
  'boundary.opened',
  'preflight.local_finished',
  'preflight.advisory_answered',
  'review.requested',
  'review.finished',
  'code.committed',
  'code.synced',
  'handback.sent',
  'handback.accepted',
  'receipt.issued',
  'receipt.checked',
] as const
export const EVENT_ACTORS = ['person', 'agent', 'engine', 'factory'] as const
export const SESSION_STATES = ['active', 'lease_lost', 'handed_back', 'closed'] as const

const Seq = z.int().check(z.minimum(0))
const Instant = z.iso.datetime({ offset: false, precision: 3 })

/**
 * One event in a session's log. `hash` covers everything else in it (with `at` as integer milliseconds), and `prev` is
 * the hash of the one before, so the UI can check the chain it received. The payload's shape depends on `type`
 * (docs/data-model.md, the event table); each type's schema joins the contract with the module that writes it.
 */
export const Event = z.object({
  sessionId: z.string(),
  seq: Seq,
  id: z.string(),
  type: z.enum(EVENT_TYPES),
  actor: z.enum(EVENT_ACTORS),
  prev: z.nullable(z.string()),
  hash: z.string(),
  payload: z.record(z.string(), z.unknown()),
  at: Instant,
})
export type Event = z.infer<typeof Event>

export const Session = z.object({
  id: z.string(),
  leaseId: z.string(),
  roomId: z.string(),
  baseCommit: z.string(),
  state: z.enum(SESSION_STATES),
  eventCount: Seq,
  headHash: z.nullable(z.string()),
  startedAt: Instant,
  endedAt: z.nullable(Instant),
})
export type Session = z.infer<typeof Session>

const SessionRef = z.object({ sessionId: z.string().check(z.minLength(1)) })

export const LogPage = z.object({ events: z.array(Event), nextSeq: z.nullable(Seq) })
export type LogPage = z.infer<typeof LogPage>

export const session = {
  /** The active session on this device, or null when there's none. */
  current: base.output(z.nullable(Session)),
  get: base.input(SessionRef).output(Session),
  /** A page of the log from `fromSeq` (default 0), at most `limit` events (default 200, at most 1000). */
  log: base
    .input(
      z.extend(SessionRef, {
        fromSeq: z.optional(Seq),
        limit: z.optional(z.int().check(z.minimum(1), z.maximum(1000))),
      }),
    )
    .output(LogPage),
  /**
   * The log from `fromSeq` (default 0), then each new event as it's written, until the client stops. Each event's id
   * on the stream is its `seq`, so a client that reconnects with Last-Event-ID carries on with the next one: no gap,
   * no repeat.
   */
  subscribe: base.input(z.extend(SessionRef, { fromSeq: z.optional(Seq) })).output(eventIterator(Event)),
}
