// For the sessions tests: a seeded database with a lease and a room, and a Ctx around it.

import type { Tx } from '../../db/db.ts'
import { seeded } from '../../db/fixtures.ts'
import { createBus } from '../../kernel/bus.ts'
import type { Ctx } from '../../kernel/ctx.ts'
import type { SessionId } from '../../kernel/ids.ts'
import { ok, type AppError, type Result } from '../../kernel/result.ts'
import { append, startSession } from './index.ts'

export const unwrap = <T>(result: Result<T, AppError>): T => {
  if (!result.ok) throw new Error(`${result.error.code}: ${result.error.message}`)
  return result.value
}

export function setup(path?: string) {
  const s = seeded(path, { session: false })
  const ctx: Ctx = { db: s.db, clock: s.clock, newId: s.newId, bus: createBus() }
  const start = () =>
    unwrap(startSession(ctx, { leaseId: s.ids.lease, roomId: s.ids.room, baseCommit: 'abc1234' })).id as SessionId
  /** Appends one agent message in its own transaction. */
  const say = (sessionId: string, text: string) => {
    s.clock.advance(1000)
    return unwrap(
      ctx.db.transact((tx) =>
        append(ctx, tx, sessionId, { type: 'agent.message', actor: 'agent', payload: { from: 'agent', text } }),
      ),
    )
  }
  return { ...s, ctx, start, say }
}

/** Runs `fn` in a transaction that commits, and returns what it returned. */
export function inTx<T>(ctx: Ctx, fn: (tx: Tx) => T): T {
  let out!: T
  ctx.db.transact((tx) => {
    out = fn(tx)
    return ok(undefined)
  })
  return out
}
