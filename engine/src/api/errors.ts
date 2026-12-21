// Errors on their way out. A module's `AppError` becomes the contract's error by its code (the compiler already
// checked the code is in the catalog); an oRPC validation failure becomes BAD_INPUT with the issues; anything else
// (a bug) becomes INTERNAL with nothing from its cause, which is logged instead. So no stack trace or SQL ever
// reaches the UI.
import { errorCatalog, type ErrorCode, type ErrorData } from '@avel/engine-contract'
import { ORPCError, ValidationError } from '@orpc/server'
import type { AppError } from '../kernel/result.ts'

type ContractError = ORPCError<ErrorCode, unknown>

const contractError = (
  code: ErrorCode,
  message: string = errorCatalog[code].message,
  data: ErrorData = { retryable: false },
): ContractError => new ORPCError(code, { status: errorCatalog[code].status, message, data })

const isContractError = (e: unknown): e is ContractError =>
  e instanceof ORPCError && Object.hasOwn(errorCatalog, e.code)

/** A module's error as the API sends it. */
export const toWireError = (error: AppError): ContractError =>
  contractError(error.code, error.message, {
    retryable: error.retryable,
    ...(error.details ? { details: error.details } : {}),
  })

/** Whatever a route threw, as one of the contract's codes. `onBug` sees the original when it's not one. */
export function toContractError(thrown: unknown, onBug: (error: unknown) => void): ContractError {
  if (thrown instanceof ORPCError && thrown.code === 'BAD_REQUEST' && thrown.cause instanceof ValidationError) {
    const issues = thrown.cause.issues.map((i) => ({
      path: (i.path ?? []).map((p) => (typeof p === 'object' ? p.key : p)).join('.'),
      message: i.message,
    }))
    return contractError('BAD_INPUT', undefined, { retryable: false, details: { issues } })
  }
  if (isContractError(thrown) && thrown.code !== 'INTERNAL') return thrown
  onBug(thrown)
  return contractError('INTERNAL')
}

/**
 * A request that failed outside any route. Route errors arrive already mapped (toContractError) and pass through.
 * What's left is oRPC failing to decode the request, the caller's bad input; it's still logged through `onOther`,
 * in case it was something else.
 */
export function toRequestError(thrown: unknown, onOther: (error: unknown) => void): ContractError {
  if (isContractError(thrown)) return thrown
  onOther(thrown)
  return contractError('BAD_INPUT', 'The request body could not be read.')
}
