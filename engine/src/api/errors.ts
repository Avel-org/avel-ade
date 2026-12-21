// Errors on their way out. A module's `AppError` becomes the contract's error by its code; an oRPC validation failure
// becomes BAD_INPUT with the issues; anything else (a bug) becomes INTERNAL with nothing from its cause, which is logged
// here instead. One place, so no stack trace or SQL ever reaches the UI.
import { errorCatalog, type ErrorCode } from '@avel/engine-contract'
import { ORPCError, ValidationError } from '@orpc/server'
import type { AppError } from '../kernel/result.ts'

const isCode = (code: string): code is ErrorCode => Object.hasOwn(errorCatalog, code)

/** A module's error as the API sends it. A code missing from the catalog is a bug, so it's sent as INTERNAL. */
export function toWireError(error: AppError): ORPCError<ErrorCode, unknown> {
  if (!isCode(error.code)) return internal()
  return new ORPCError(error.code, {
    status: errorCatalog[error.code].status,
    message: error.message,
    data: { retryable: error.retryable, ...(error.details ? { details: error.details } : {}) },
  })
}

export const internal = () =>
  new ORPCError('INTERNAL', {
    status: errorCatalog.INTERNAL.status,
    message: errorCatalog.INTERNAL.message,
    data: { retryable: false },
  })

/** Whatever a procedure threw, as one of the contract's codes. `onBug` sees the original when it's not one. */
export function toContractError(thrown: unknown, onBug: (error: unknown) => void): ORPCError<ErrorCode, unknown> {
  if (thrown instanceof ORPCError) {
    if (thrown.cause instanceof ValidationError && thrown.code === 'BAD_REQUEST') {
      const issues = thrown.cause.issues.map((i) => ({
        path: (i.path ?? []).map((p) => (typeof p === 'object' ? p.key : p)).join('.'),
        message: i.message,
      }))
      return new ORPCError('BAD_INPUT', {
        status: errorCatalog.BAD_INPUT.status,
        message: errorCatalog.BAD_INPUT.message,
        data: { retryable: false, details: { issues } },
      })
    }
    if (isCode(thrown.code) && thrown.code !== 'INTERNAL') return thrown as ORPCError<ErrorCode, unknown>
  }
  onBug(thrown)
  return internal()
}
