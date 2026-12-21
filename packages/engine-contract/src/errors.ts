// The engine API's one error shape (backend-modules.md §4): `code`, `message`, `retryable`, `details`. On the wire it's
// an oRPC error: its `code` and `message`, with `retryable` and `details` in its `data`. The UI decides on `code`,
// never on the message.
import * as z from 'zod/mini'

export const ErrorData = z.object({
  retryable: z.boolean(),
  details: z.optional(z.record(z.string(), z.unknown())),
})
export type ErrorData = z.infer<typeof ErrorData>

const entry = <S extends number>(status: S, message: string) => ({ status, message, data: ErrorData })

/**
 * Every code the engine API can answer with, its HTTP status and what it means, as oRPC's error map. A new code
 * starts here; the engine's `appError` takes only these, so the compiler checks every one.
 */
export const errorCatalog = {
  BAD_INPUT: entry(400, 'The request was not in the expected shape.'),
  NOT_FOUND: entry(404, 'It does not exist.'),
  KEY_REUSED: entry(409, 'That idempotency key was already used for something else.'),
  ALREADY_SETTLED: entry(409, 'It has already finished.'),
  BAD_TRANSITION: entry(409, 'It cannot move to that state from where it is.'),
  SESSION_ENDED: entry(409, 'The session has ended.'),
  SESSION_NOT_ACTIVE: entry(409, 'The session is not active.'),
  SESSION_ALREADY_OPEN: entry(409, 'A session is already open there.'),
  STALE_VERSION: entry(409, 'It changed since it was read.'),
  LOG_BROKEN: entry(409, "The session's log does not check."),
  NOT_BUILT: entry(501, 'The engine does not do this yet.'),
  INTERNAL: entry(500, 'Something went wrong in the engine.'),
}

export type ErrorCode = keyof typeof errorCatalog
export const errorCodes = Object.keys(errorCatalog) as ErrorCode[]
