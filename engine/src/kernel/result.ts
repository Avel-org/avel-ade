// Results: bad data from outside is a value, not an exception. Exceptions are for bugs.

export type Result<T, E = AppError> =
  { readonly ok: true; readonly value: T } | { readonly ok: false; readonly error: E }

export const ok = <T>(value: T): Result<T, never> => ({ ok: true, value })
export const err = <E>(error: E): Result<never, E> => ({ ok: false, error })

/** The one error shape across the engine API. The UI decides on `code`, never on the message. */
export type AppError = {
  readonly code: string
  readonly message: string
  readonly retryable: boolean
  readonly details?: Readonly<Record<string, unknown>>
}

export const appError = (
  code: string,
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
