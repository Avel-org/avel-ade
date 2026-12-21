// Results: bad data from outside is a value, not an exception. Exceptions are for bugs.

import type { ErrorCode } from '@avel/engine-contract'

export type Result<T, E = AppError> =
  { readonly ok: true; readonly value: T } | { readonly ok: false; readonly error: E }

export const ok = <T>(value: T): Result<T, never> => ({ ok: true, value })
export const err = <E>(error: E): Result<never, E> => ({ ok: false, error })

/**
 * The one error shape across the engine API. The UI decides on `code`, never on the message. Codes come from the
 * contract's catalog, so a module can't return one the API doesn't know.
 */
export type AppError = {
  readonly code: ErrorCode
  readonly message: string
  readonly retryable: boolean
  readonly details?: Readonly<Record<string, unknown>>
}

export const appError = (
  code: ErrorCode,
  message: string,
  options: Partial<Pick<AppError, 'retryable' | 'details'>> = {},
): AppError => ({
  code,
  message,
  retryable: options.retryable ?? false,
  ...(options.details ? { details: options.details } : {}),
})

/** Ends every `switch` over a state, so a new state can't be forgotten. */
export function assertNever(value: never): never {
  throw new Error(`Unhandled value: ${JSON.stringify(value)}`)
}
