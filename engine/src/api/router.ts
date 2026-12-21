// The engine API's router: the contract, implemented. Each route calls one module's `index.ts` and turns its
// `Result` into an answer or a contract error (errors.ts).
import { contract, CONTRACT_VERSION } from '@avel/engine-contract'
import { implement } from '@orpc/server'
import type { Ctx } from '../kernel/ctx.ts'

/** What every request's handler gets. Built once per engine, never per request. */
export type ApiContext = {
  readonly ctx: Ctx
  readonly version: string
  readonly factoryToken: boolean
}

/** The contract, ready to implement. Tests use it to build routers of their own. */
export const os = implement(contract).$context<ApiContext>()

export const router = os.router({
  engine: {
    health: os.engine.health.handler(({ context }) => ({
      engine: 'avel-engine' as const,
      version: context.version,
      contract: CONTRACT_VERSION,
      factoryToken: context.factoryToken,
    })),
  },
})

export type Router = typeof router
