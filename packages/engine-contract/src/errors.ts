// The engine API's one error shape (backend-modules.md §4): `code`, `message`, `retryable`, `details`. On the wire it's
// an oRPC error: its `code` and `message`, with `retryable` and `details` in its `data`. The UI decides on `code`,
// never on the message.
import * as z from 'zod/mini'

export const ErrorData = z.object({
  retryable: z.boolean(),
  details: z.optional(z.record(z.string(), z.unknown())),
})
export type ErrorData = z.infer<typeof ErrorData>

/** Every code the engine API can answer with, its HTTP status and what it means. A new code starts here. */
export const errorCatalog = {
  BAD_INPUT: { status: 400, message: 'The request was not in the expected shape.' },
  NOT_FOUND: { status: 404, message: 'It does not exist.' },
  KEY_REUSED: { status: 409, message: 'That idempotency key was already used for something else.' },
  SESSION_ENDED: { status: 409, message: 'The session has ended.' },
  SESSION_NOT_ACTIVE: { status: 409, message: 'The session is not active.' },
  SESSION_ALREADY_OPEN: { status: 409, message: 'A session is already open there.' },
  STALE_VERSION: { status: 409, message: 'It changed since it was read.' },
  LOG_BROKEN: { status: 409, message: "The session's log does not check." },
  NOT_BUILT: { status: 501, message: 'The engine does not do this yet.' },
  INTERNAL: { status: 500, message: 'Something went wrong in the engine.' },
} as const satisfies Record<string, { status: number; message: string }>

export type ErrorCode = keyof typeof errorCatalog
export const errorCodes = Object.keys(errorCatalog) as ErrorCode[]

/** The catalog as oRPC's error map: each code carries `ErrorData`. */
export const errorMap = Object.fromEntries(
  errorCodes.map((code) => [code, { ...errorCatalog[code], data: ErrorData }]),
) as { [C in ErrorCode]: (typeof errorCatalog)[C] & { data: typeof ErrorData } }
