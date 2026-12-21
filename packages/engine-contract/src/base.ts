import { oc } from '@orpc/contract'
import { errorCatalog } from './errors.ts'

/** The one base every route extends, so every route can answer with any code in the catalog. */
export const base = oc.errors(errorCatalog)
