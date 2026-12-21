// Engine shapes to the contract's. Times go from integer milliseconds to ISO instants (and back, for checking a
// received event's hash); everything else passes through as it is.
import type { Event, Session as WireSession } from '@avel/engine-contract'
import type { Session, StoredEvent } from '../modules/sessions/index.ts'

const instant = (ms: number) => new Date(ms).toISOString()

export const toWireEvent = (event: StoredEvent): Event => ({
  sessionId: event.sessionId,
  seq: event.seq,
  id: event.id,
  type: event.type,
  actor: event.actor,
  prev: event.prev,
  hash: event.hash,
  payload: { ...event.payload },
  at: instant(event.at),
})

/** A received event as the engine stores it, so its hash can be checked again. */
export const fromWireEvent = (event: Event): StoredEvent => ({ ...event, at: Date.parse(event.at) })

export const toWireSession = (session: Session): WireSession => ({
  id: session.id,
  leaseId: session.leaseId,
  roomId: session.roomId,
  baseCommit: session.baseCommit,
  state: session.state,
  eventCount: session.eventCount,
  headHash: session.headHash,
  startedAt: instant(session.startedAt),
  endedAt: session.endedAt === null ? null : instant(session.endedAt),
})
