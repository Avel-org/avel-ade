import { contract, CONTRACT_VERSION } from '@avel/engine-contract'
import { ORPCError } from '@orpc/client'
import { implement } from '@orpc/server'
import { RPCHandler } from '@orpc/server/fetch'
import { afterEach, describe, expect, it, vi } from 'vitest'

const tauri = vi.hoisted(() => ({ inApp: false, invoke: vi.fn<(cmd: string) => Promise<unknown>>() }))
vi.mock('@tauri-apps/api/core', () => ({ isTauri: () => tauri.inApp, invoke: tauri.invoke }))

import { createEngineClient } from './client'
import { checkEngine, engineClient, resetEngineInfo } from './connection'
import { readFailure } from './errors'

afterEach(() => {
  tauri.inApp = false
  tauri.invoke.mockReset()
  resetEngineInfo()
})

const TOKEN = 't0k'
type Health = { engine: 'avel-engine'; version: string; contract: string; factoryToken: boolean }

/**
 * A stand-in engine on the real contract and oRPC's real wire format, served through `fetch`: it checks the token
 * and the URL as the engine does, and answers health with what it's given.
 */
function engine(health: Partial<Health> = {}) {
  const os = implement(contract)
  const router = os.router({
    engine: {
      health: os.engine.health.handler(() => ({
        engine: 'avel-engine' as const,
        version: '0.1.0',
        contract: CONTRACT_VERSION,
        factoryToken: false,
        ...health,
      })),
    },
  })
  const handler = new RPCHandler(router)
  const seen: Request[] = []
  const fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const req = input instanceof Request ? input : new Request(input, init)
    seen.push(req)
    if (req.headers.get('authorization') !== `Bearer ${TOKEN}`) return new Response(null, { status: 401 })
    const { matched, response } = await handler.handle(req, { prefix: '/rpc' })
    return matched ? response : new Response(null, { status: 404 })
  }) as unknown as typeof globalThis.fetch
  return { fetch, seen }
}

const inApp = (token = TOKEN) => {
  tauri.inApp = true
  tauri.invoke.mockResolvedValue({ port: 4123, token })
}

describe('reaching the engine', () => {
  it('has no engine in a browser, and asks the shell for nothing', async () => {
    expect(await checkEngine()).toEqual({ state: 'browser' })
    expect(engineClient()).toBeNull()
    expect(tauri.invoke).not.toHaveBeenCalled()
  })

  it('calls engine.health on 127.0.0.1 under /rpc, with the port and token the shell gave it', async () => {
    inApp()
    const { fetch, seen } = engine({ factoryToken: true })
    expect(await checkEngine(fetch)).toEqual({
      state: 'connected',
      port: 4123,
      engine: 'avel-engine',
      version: '0.1.0',
      factoryToken: true,
    })
    expect(tauri.invoke).toHaveBeenCalledWith('engine_info')
    expect(seen[0]!.url).toMatch(/^http:\/\/127\.0\.0\.1:4123\/rpc\/engine\/health/)
    expect(seen[0]!.headers.get('authorization')).toBe(`Bearer ${TOKEN}`)
  })

  it('says one side needs an update when the engine serves another contract', async () => {
    inApp()
    expect(await checkEngine(engine({ contract: '9.0.0', version: '2.0.0' }).fetch)).toEqual({
      state: 'outdated',
      engine: '2.0.0',
      served: '9.0.0',
      expected: CONTRACT_VERSION,
    })
  })

  it('says why when the engine isn’t there', async () => {
    tauri.inApp = true
    tauri.invoke.mockRejectedValue('The engine didn’t say which port it’s on.')
    expect(await checkEngine()).toEqual({ state: 'failed', reason: 'The engine didn’t say which port it’s on.' })
  })

  it('fails when the engine refuses the token', async () => {
    inApp('wrong')
    expect((await checkEngine(engine().fetch)).state).toBe('failed')
  })
})

describe('reading a failed call', () => {
  it('takes the code and whether to try again from the contract’s error, not its message', async () => {
    const os = implement(contract)
    const router = os.router({
      engine: {
        health: os.engine.health.handler(({ errors }) => {
          throw errors.STALE_VERSION({ data: { retryable: true, details: { seq: 4 } } })
        }),
      },
    })
    const handler = new RPCHandler(router)
    const fetch = (async (req: Request) =>
      (await handler.handle(req, { prefix: '/rpc' })).response!) as unknown as typeof globalThis.fetch
    const failure = await createEngineClient({ port: 1, token: TOKEN }, fetch)
      .engine.health()
      .then(() => null, readFailure)
    expect(failure).toEqual({
      code: 'STALE_VERSION',
      message: 'It changed since it was read.',
      retryable: true,
      details: { seq: 4 },
    })
  })

  it('offers Try again when nothing answers, and never for a code the contract doesn’t know', () => {
    expect(readFailure(new TypeError('Failed to fetch'))).toMatchObject({ code: 'UNREACHABLE', retryable: true })
    expect(readFailure(new ORPCError('TEAPOT', { message: 'no' }))).toEqual({
      code: 'UNKNOWN',
      message: 'no',
      retryable: false,
    })
  })
})
