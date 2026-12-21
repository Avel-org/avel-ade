// @avel/engine-contract: the engine API's shapes. The UI's client and the engine's router are both built from
// `contract`, so neither side writes a type of its own (backend-modules.md §6).
import { engine } from './engine.ts'

/** Bumped on any change a client must know about; `engine.health` reports it. */
export const CONTRACT_VERSION = '0.1.0'

export const contract = {
  engine,
}
export type Contract = typeof contract

export { Health } from './engine.ts'
export { ErrorData, errorCatalog, errorCodes, errorMap, type ErrorCode } from './errors.ts'
