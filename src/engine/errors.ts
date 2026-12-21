import { ErrorData, type ErrorCode, errorCodes } from '@avel/engine-contract'
import { ORPCError } from '@orpc/client'

// What a failed engine call means to the UI. The engine answers with a code from the contract's catalog and says
// whether trying again can help; the UI decides on those two, never on the message (backend-modules.md §4).

export interface EngineFailure {
  /** the contract's code; UNREACHABLE when the engine didn't answer at all, UNKNOWN for a code the contract lacks */
  code: ErrorCode | 'UNREACHABLE' | 'UNKNOWN'
  message: string
  /** whether to offer Try again */
  retryable: boolean
  details?: Record<string, unknown>
}

const isCode = (code: string): code is ErrorCode => (errorCodes as readonly string[]).includes(code)

/** Any thrown value from an engine call, as a failure the UI can act on. */
export function readFailure(e: unknown): EngineFailure {
  if (e instanceof ORPCError) {
    const data = ErrorData.safeParse(e.data)
    const details = data.success ? data.data.details : undefined
    return {
      code: isCode(e.code) ? e.code : 'UNKNOWN',
      message: e.message,
      retryable: data.success && data.data.retryable,
      ...(details ? { details } : {}),
    }
  }
  // fetch rejects with a TypeError when nothing answers on the port: the engine stopped or is restarting
  if (e instanceof TypeError) return { code: 'UNREACHABLE', message: 'The engine didn’t answer.', retryable: true }
  const message = typeof e === 'string' ? e : e instanceof Error ? e.message : 'Unknown error.'
  return { code: 'UNKNOWN', message, retryable: false }
}
