// The events this module writes, and what it does with the log when the session tables are rebuilt from it.

import { z } from 'zod'
import type { Tx } from '../../db/db.ts'
import type { StoredEvent } from './store.ts'

const sha = (min: number, max: number) => z.string().regex(new RegExp(`^[0-9a-f]{${min},${max}}$`))

export const SessionStarted = z.strictObject({
  leaseId: z.string().min(1),
  roomId: z.string().min(1),
  baseCommit: sha(7, 40),
})
export type SessionStarted = z.infer<typeof SessionStarted>

/** What a session was resumed after. */
export const RESUMED_AFTER = ['engine_restarted', 'room_restarted', 'device_slept'] as const
export const SessionResumed = z.strictObject({ after: z.enum(RESUMED_AFTER) })
export type SessionResumed = z.infer<typeof SessionResumed>

/** How a session ends. (`lease_lost` isn't an end: the session waits, and the factory module moves it there.) */
export const ENDED_STATES = ['handed_back', 'closed'] as const
export const SessionEnded = z.strictObject({ state: z.enum(ENDED_STATES) })
export type SessionEnded = z.infer<typeof SessionEnded>

/** A module's part in a replay: the tables it rebuilds, and how each event changes them. */
export type Projection = {
  readonly module: string
  readonly tables: readonly string[]
  readonly apply: (tx: Tx, event: StoredEvent) => void
}

/** SESSION from the log. Separate code from the service on purpose: the replay test checks the two agree. */
export const sessionProjection: Projection = {
  module: 'sessions',
  tables: ['session'],
  apply(tx, event) {
    switch (event.type) {
      case 'session.started': {
        const p = SessionStarted.parse(event.payload)
        tx.run(
          `INSERT INTO session (id, lease_id, room_id, base_commit, state, started_at) VALUES (?, ?, ?, ?, 'active', ?)`,
          [event.sessionId, p.leaseId, p.roomId, p.baseCommit, event.at],
        )
        return
      }
      case 'session.ended': {
        const p = SessionEnded.parse(event.payload)
        tx.run('UPDATE session SET state = ?, ended_at = ? WHERE id = ?', [p.state, event.at, event.sessionId])
        return
      }
      case 'lease.lost':
        tx.run(`UPDATE session SET state = 'lease_lost' WHERE id = ? AND state = 'active'`, [event.sessionId])
        return
      default:
        return // the other events don't change SESSION (its head is kept by the log's own trigger)
    }
  },
}
