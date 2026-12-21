import { contract, CONTRACT_VERSION } from '@avel/engine-contract'
import { ORPCError } from '@orpc/client'
import { implement } from '@orpc/server'
import { RPCHandler } from '@orpc/server/fetch'

import { fakeEngine, TOKEN } from '@/test/fake-engine'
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

const engine = (health: NonNullable<Parameters<typeof fakeEngine>[0]>['health'] = {}) => fakeEngine({ health })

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
    const seen: Request[] = []
    const { fetch: serve } = engine({ factoryToken: true })
    const fetch = ((req: Request) => (seen.push(req), serve(req))) as typeof globalThis.fetch
    expect(await checkEngine(fetch)).toEqual({
      state: 'connected',
      port: 4123,
      engine: 'avel-engine',
      version: '0.2.0',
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
      session: {
        current: os.session.current.handler(() => null),
        get: os.session.get.handler(({ errors }) => {
          throw errors.NOT_BUILT({ data: { retryable: false } })
        }),
        log: os.session.log.handler(() => ({ events: [], nextSeq: null })),
        subscribe: os.session.subscribe.handler(async function* () {}),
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
