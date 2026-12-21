// @avel/engine-contract: the engine API's shapes. The UI's client and the engine's router are both built from
// `contract`, so neither side writes a type of its own (backend-modules.md §6).
import { engine } from './engine.ts'
import { session } from './session.ts'

/** Bumped on any change a client must know about; `engine.health` reports it. */
export const CONTRACT_VERSION = '0.2.0'

export const contract = {
  engine,
  session,
}
export type Contract = typeof contract

export { Health } from './engine.ts'
export { Event, EVENT_ACTORS, EVENT_TYPES, LogPage, Session, SESSION_STATES } from './session.ts'
export { ErrorData, errorCatalog, errorCodes, type ErrorCode } from './errors.ts'
