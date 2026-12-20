// The SQL for this module's tables (SESSION, EVENT, COMMAND, BLOB), and nothing else.

import type { Reader, Tx } from '../../db/db.ts'
import type { CommandKind, CommandState, EventActor, EventType, SessionState } from '../../db/values.ts'

export type SessionRow = {
  id: string
  lease_id: string
  room_id: string
  base_commit: string
  state: SessionState
  event_count: number
  head_hash: string | null
  started_at: number
  ended_at: number | null
}

/** An event as the log holds it. `at` is integer UTC milliseconds. */
export type StoredEvent = {
  readonly sessionId: string
  readonly seq: number
  readonly id: string
  readonly type: EventType
  readonly actor: EventActor
  readonly prev: string | null
  readonly hash: string
  readonly payload: Readonly<Record<string, unknown>>
  readonly at: number
}

type EventRow = {
  session_id: string
  seq: number
  id: string
  type: EventType
  actor: EventActor
  prev: string | null
  hash: string
  payload: string
  at: number
}

const toEvent = (row: EventRow): StoredEvent => ({
  sessionId: row.session_id,
  seq: row.seq,
  id: row.id,
  type: row.type,
  actor: row.actor,
  prev: row.prev,
  hash: row.hash,
  payload: JSON.parse(row.payload) as Record<string, unknown>,
  at: row.at,
})

export type CommandRow = {
  id: string
  session_id: string
  run_id: string | null
  kind: CommandKind
  idempotency_key: string
  state: CommandState
  attempts: number
  issued_seq: number
  result_seq: number | null
  updated_at: number
}

// ------------------------------------------------------------------ sessions

export const getSession = (r: Reader, id: string) => r.get<SessionRow>('SELECT * FROM session WHERE id = ?', [id])

export const latestActiveSession = (r: Reader) =>
  r.get<SessionRow>(`SELECT * FROM session WHERE state = 'active' ORDER BY started_at DESC, id DESC LIMIT 1`)

export function insertSession(
  tx: Tx,
  row: Pick<SessionRow, 'id' | 'lease_id' | 'room_id' | 'base_commit' | 'started_at'>,
) {
  tx.run(
    `INSERT INTO session (id, lease_id, room_id, base_commit, state, started_at) VALUES (?, ?, ?, ?, 'active', ?)`,
    [row.id, row.lease_id, row.room_id, row.base_commit, row.started_at],
  )
}

export function endSession(tx: Tx, id: string, state: 'handed_back' | 'closed', at: number) {
  tx.run('UPDATE session SET state = ?, ended_at = ? WHERE id = ?', [state, at, id])
}

// ------------------------------------------------------------------ the log

export const head = (r: Reader, sessionId: string) =>
  r.get<{ event_count: number; head_hash: string | null; state: SessionState }>(
    'SELECT event_count, head_hash, state FROM session WHERE id = ?',
    [sessionId],
  )

/** Sessions not yet ended (active, or waiting on a lost lease) on this lease or in this room. */
export const openSessionsOn = (r: Reader, leaseId: string, roomId: string) =>
  r.all<SessionRow>(`SELECT * FROM session WHERE state IN ('active', 'lease_lost') AND (lease_id = ? OR room_id = ?)`, [
    leaseId,
    roomId,
  ])

export function insertEvent(tx: Tx, event: StoredEvent, payloadJson: string) {
  tx.run(
    'INSERT INTO event (session_id, seq, id, type, actor, prev, hash, payload, at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
    [event.sessionId, event.seq, event.id, event.type, event.actor, event.prev, event.hash, payloadJson, event.at],
  )
}

export const events = (r: Reader, sessionId: string, fromSeq: number, limit: number) =>
  r
    .all<EventRow>('SELECT * FROM event WHERE session_id = ? AND seq >= ? ORDER BY seq LIMIT ?', [
      sessionId,
      fromSeq,
      limit,
    ])
    .map(toEvent)

export const getEvent = (r: Reader, sessionId: string, seq: number) => {
  const row = r.get<EventRow>('SELECT * FROM event WHERE session_id = ? AND seq = ?', [sessionId, seq])
  return row && toEvent(row)
}

/** Every event of every session, in the order they were appended (the table's rowid). */
export const allEventsInOrder = (r: Reader) => r.all<EventRow>('SELECT * FROM event ORDER BY rowid').map(toEvent)

// ------------------------------------------------------------------ the command ledger

export const getCommand = (r: Reader, key: string) =>
  r.get<CommandRow>('SELECT * FROM command WHERE idempotency_key = ?', [key])

export function insertCommand(tx: Tx, row: Omit<CommandRow, 'state' | 'attempts' | 'result_seq'>) {
  tx.run(
    `INSERT INTO command (id, session_id, run_id, kind, idempotency_key, state, attempts, issued_seq, updated_at)
     VALUES (?, ?, ?, ?, ?, 'pending', 0, ?, ?)`,
    [row.id, row.session_id, row.run_id, row.kind, row.idempotency_key, row.issued_seq, row.updated_at],
  )
}

export function updateCommand(
  tx: Tx,
  key: string,
  change: { state: CommandState; attempts: number; result_seq: number | null; updated_at: number },
) {
  tx.run('UPDATE command SET state = ?, attempts = ?, result_seq = ?, updated_at = ? WHERE idempotency_key = ?', [
    change.state,
    change.attempts,
    change.result_seq,
    change.updated_at,
    key,
  ])
}

export const commandsIn = (r: Reader, sessionId: string, states: readonly CommandState[], runId?: string) =>
  r.all<CommandRow>(
    `SELECT * FROM command WHERE session_id = ? AND state IN (${states.map(() => '?').join(', ')})
     ${runId ? 'AND run_id = ?' : ''} ORDER BY issued_seq`,
    [sessionId, ...states, ...(runId ? [runId] : [])],
  )

// ------------------------------------------------------------------ blobs

export type BlobRow = {
  sha256: string
  size: number
  media_type: string
  bytes: Uint8Array | null
  created_at: number
  last_used_at: number
  pruned_at: number | null
}

export const getBlob = (r: Reader, sha256: string) => r.get<BlobRow>('SELECT * FROM blob WHERE sha256 = ?', [sha256])

export function insertBlob(tx: Tx, row: Omit<BlobRow, 'pruned_at' | 'last_used_at'>) {
  tx.run('INSERT INTO blob (sha256, size, media_type, bytes, created_at, last_used_at) VALUES (?, ?, ?, ?, ?, ?)', [
    row.sha256,
    row.size,
    row.media_type,
    row.bytes,
    row.created_at,
    row.created_at,
  ])
}

export function touchBlob(tx: Tx, sha256: string, at: number, restore?: Uint8Array) {
  if (restore)
    tx.run('UPDATE blob SET bytes = ?, pruned_at = NULL, last_used_at = ? WHERE sha256 = ?', [restore, at, sha256])
  else tx.run('UPDATE blob SET last_used_at = ? WHERE sha256 = ?', [at, sha256])
}

export function pruneBlob(tx: Tx, sha256: string, at: number) {
  tx.run('UPDATE blob SET bytes = NULL, pruned_at = ? WHERE sha256 = ? AND bytes IS NOT NULL', [at, sha256])
}
