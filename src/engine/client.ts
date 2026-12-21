import type { Contract } from '@avel/engine-contract'
import { createORPCClient } from '@orpc/client'
import { RPCLink } from '@orpc/client/fetch'
import type { ContractRouterClient } from '@orpc/contract'

import type { EngineInfo } from './connection'

// The engine API, typed from the contract package the engine itself is built from (@avel/engine-contract), so the
// UI never writes a shape of its own. Calls go to 127.0.0.1 under /rpc with the launch token; the token stays in
// memory, in this client's headers only.

export type EngineClient = ContractRouterClient<Contract>

/** A client for one launch of the engine. `fetch` is for tests: a stand-in server on the same contract. */
export function createEngineClient({ port, token }: EngineInfo, fetch?: typeof globalThis.fetch): EngineClient {
  const link = new RPCLink({
    url: `http://127.0.0.1:${port}/rpc`,
    headers: { authorization: `Bearer ${token}` },
    ...(fetch ? { fetch: (request: Request) => fetch(request) } : {}),
  })
  return createORPCClient(link)
}
