// The engine API's router: the contract, implemented. Each route calls one module's `index.ts` and turns its
// `Result` into an answer or a contract error (errors.ts).
import { contract, CONTRACT_VERSION } from '@avel/engine-contract'
import { implement, withEventMeta } from '@orpc/server'
import type { Ctx } from '../kernel/ctx.ts'
import { appError, type Result } from '../kernel/result.ts'
import * as sessions from '../modules/sessions/index.ts'
import { toWireError } from './errors.ts'
import { toWireEvent, toWireSession } from './wire.ts'

/** What every request's handler gets. Built once per engine, never per request. */
export type ApiContext = {
  readonly ctx: Ctx
  readonly version: string
  readonly factoryToken: boolean
}

/** The contract, ready to implement. Tests use it to build routers of their own. */
export const os = implement(contract).$context<ApiContext>()

/** A module's answer, or its error thrown as the contract's. */
function unwrap<T>(result: Result<T>): T {
  if (!result.ok) throw toWireError(result.error)
  return result.value
}

/**
 * Where a subscription starts: after the last event the client saw (Last-Event-ID, sent when it reconnects), else at
 * `fromSeq`, else at the beginning.
 */
function startSeq(lastEventId: string | undefined, fromSeq: number | undefined): Result<number> {
  if (lastEventId === undefined) return { ok: true, value: fromSeq ?? 0 }
  const seen = Number(lastEventId)
  if (!/^\d+$/.test(lastEventId) || !Number.isSafeInteger(seen))
    return { ok: false, error: appError('BAD_INPUT', 'Last-Event-ID must be the seq of an event') }
  return { ok: true, value: seen + 1 }
}

export const router = os.router({
  engine: {
    health: os.engine.health.handler(({ context }) => ({
      engine: 'avel-engine' as const,
      version: context.version,
      contract: CONTRACT_VERSION,
      factoryToken: context.factoryToken,
    })),
  },
  session: {
    current: os.session.current.handler(({ context }) => {
      const current = sessions.currentSession(context.ctx)
      return current === null ? null : toWireSession(current)
    }),
    get: os.session.get.handler(({ context, input }) =>
      toWireSession(unwrap(sessions.getSession(context.ctx, input.sessionId))),
    ),
    log: os.session.log.handler(({ context, input }) => {
      const page = unwrap(
        sessions.logPage(context.ctx, input.sessionId, {
          ...(input.fromSeq === undefined ? {} : { fromSeq: input.fromSeq }),
          ...(input.limit === undefined ? {} : { limit: input.limit }),
        }),
      )
      return { events: page.events.map(toWireEvent), nextSeq: page.nextSeq }
    }),
    // Checked before the stream starts, so an unknown session is an error answer, not an empty stream.
    subscribe: os.session.subscribe.handler(({ context, input, signal, lastEventId }) => {
      const fromSeq = unwrap(startSeq(lastEventId, input.fromSeq))
      const events = unwrap(
        sessions.subscribe(context.ctx, input.sessionId, { fromSeq, ...(signal ? { signal } : {}) }),
      )
      return (async function* () {
        for await (const event of events) yield withEventMeta(toWireEvent(event), { id: String(event.seq) })
      })()
    }),
  },
})

export type Router = typeof router
