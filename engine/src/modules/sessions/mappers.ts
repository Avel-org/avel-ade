// Rows to the shapes the rest of the engine uses.

import type { CommandKind, CommandState, SessionState } from '../../db/values.ts'
import type { CommandRow, SessionRow } from './store.ts'

export type Session = {
  readonly id: string
  readonly leaseId: string
  readonly roomId: string
  readonly baseCommit: string
  readonly state: SessionState
  readonly eventCount: number
  readonly headHash: string | null
  readonly startedAt: number
  readonly endedAt: number | null
}

export const toSession = (row: SessionRow): Session => ({
  id: row.id,
  leaseId: row.lease_id,
  roomId: row.room_id,
  baseCommit: row.base_commit,
  state: row.state,
  eventCount: row.event_count,
  headHash: row.head_hash,
  startedAt: row.started_at,
  endedAt: row.ended_at,
})

export type Command = {
  readonly id: string
  readonly sessionId: string
  readonly runId: string | null
  readonly kind: CommandKind
  readonly idempotencyKey: string
  readonly state: CommandState
  readonly attempts: number
  readonly issuedSeq: number
  readonly resultSeq: number | null
  readonly updatedAt: number
}

export const toCommand = (row: CommandRow): Command => ({
  id: row.id,
  sessionId: row.session_id,
  runId: row.run_id,
  kind: row.kind,
  idempotencyKey: row.idempotency_key,
  state: row.state,
  attempts: row.attempts,
  issuedSeq: row.issued_seq,
  resultSeq: row.result_seq,
  updatedAt: row.updated_at,
})
