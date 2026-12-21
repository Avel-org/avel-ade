// The engine itself: is it there, which one is it, and does it have a factory token.
import * as z from 'zod/mini'
import { base } from './base.ts'

export const Health = z.object({
  engine: z.literal('avel-engine'),
  version: z.string(),
  /** The contract the engine serves. The UI compares it with its own and asks for an update on a mismatch. */
  contract: z.string(),
  /** Whether the shell handed over a factory token. Never the token. */
  factoryToken: z.boolean(),
})
export type Health = z.infer<typeof Health>

export const engine = {
  health: base.output(Health),
}
