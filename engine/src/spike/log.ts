// SPIKE (throwaway, docs/syllabus/backend.md Lesson 1): the smallest hash-chained log that lets the spike prove
// recovery. The real log is the `sessions` module (Lesson 2): reuse the ideas, not this code.

import { createHash } from 'node:crypto'
import type { Reader, Tx } from '../db/db.ts'
import type { EventActor, EventType } from '../db/values.ts'

/**
 * RFC 8785 canonical JSON for the values events hold: keys sorted by UTF-16 code units, no spaces, numbers as
 * ECMAScript writes them (which is what RFC 8785 specifies). Undefined object members are left out, as JSON does.
 */
export function canonicalJson(value: unknown): string {
  if (value === null || typeof value === 'boolean' || typeof value === 'string') return JSON.stringify(value)
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) throw new Error('canonicalJson: numbers must be finite')
    return JSON.stringify(value)
  }
  if (Array.isArray(value)) return `[${value.map((v) => canonicalJson(v ?? null)).join(',')}]`
  if (typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonicalJson(v)}`).join(',')}}`
  }
  throw new Error(`canonicalJson: can't encode a ${typeof value}`)
}

export const sha256 = (text: string) => createHash('sha256').update(text).digest('hex')

export type LoggedEvent = {
  readonly sessionId: string
  readonly seq: number
  readonly id: string
  readonly type: EventType
  readonly actor: EventActor
  readonly prev: string | null
  readonly payload: Record<string, unknown>
  readonly at: number
}

const hashOf = (event: LoggedEvent) => sha256(canonicalJson(event))

/** Appends one event inside the caller's transaction and returns its seq. The database checks the numbering and links. */
export function append(
  tx: Tx,
  input: {
    sessionId: string
    id: string
    type: EventType
    actor: EventActor
    payload: Record<string, unknown>
    at: number
  },
): number {
  const head = tx.get<{ event_count: number; head_hash: string | null }>(
    'SELECT event_count, head_hash FROM session WHERE id = ?',
    [input.sessionId],
  )
  if (!head) throw new Error(`No session ${input.sessionId}`)
  const event: LoggedEvent = { ...input, seq: head.event_count, prev: head.head_hash }
  tx.run(
    'INSERT INTO event (session_id, seq, id, type, actor, prev, hash, payload, at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
    [
      event.sessionId,
      event.seq,
      event.id,
      event.type,
      event.actor,
      event.prev,
      hashOf(event),
      canonicalJson(event.payload),
      event.at,
    ],
  )
  return event.seq
}

export type StoredEvent = LoggedEvent & { readonly hash: string }

export function readLog(reader: Reader, sessionId: string): StoredEvent[] {
  return reader
    .all<{
      session_id: string
      seq: number
      id: string
      type: EventType
      actor: EventActor
      prev: string | null
      hash: string
      payload: string
      at: number
    }>('SELECT * FROM event WHERE session_id = ? ORDER BY seq', [sessionId])
    .map((row) => ({
      sessionId: row.session_id,
      seq: row.seq,
      id: row.id,
      type: row.type,
      actor: row.actor,
      prev: row.prev,
      hash: row.hash,
      payload: JSON.parse(row.payload) as Record<string, unknown>,
      at: row.at,
    }))
}

/** Recomputes every hash and link. Returns the first broken seq, or null when the chain holds. */
export function firstBrokenLink(events: readonly StoredEvent[]): number | null {
  let prev: string | null = null
  for (const { hash, ...event } of events) {
    if (event.prev !== prev || hashOf(event) !== hash) return event.seq
    prev = hash
  }
  return null
}
