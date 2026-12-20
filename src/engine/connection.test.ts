import { afterEach, describe, expect, it, vi } from 'vitest'

const tauri = vi.hoisted(() => ({ inApp: false, invoke: vi.fn<(cmd: string) => Promise<unknown>>() }))
vi.mock('@tauri-apps/api/core', () => ({ isTauri: () => tauri.inApp, invoke: tauri.invoke }))

import { checkEngine, resetEngineInfo } from './connection'

afterEach(() => {
  tauri.inApp = false
  tauri.invoke.mockReset()
  vi.unstubAllGlobals()
  resetEngineInfo()
})

describe('reaching the engine', () => {
  it('has no engine in a browser, and asks the shell for nothing', async () => {
    expect(await checkEngine()).toEqual({ state: 'browser' })
    expect(tauri.invoke).not.toHaveBeenCalled()
  })

  it('calls the engine on 127.0.0.1 with the port and token the shell gave it', async () => {
    tauri.inApp = true
    tauri.invoke.mockResolvedValue({ port: 4123, token: 't0k' })
    const fetch = vi
      .fn<typeof globalThis.fetch>()
      .mockResolvedValue(new Response(JSON.stringify({ engine: 'stand-in', factoryToken: false })))
    vi.stubGlobal('fetch', fetch)
    expect(await checkEngine()).toEqual({ state: 'connected', port: 4123, engine: 'stand-in', factoryToken: false })
    expect(tauri.invoke).toHaveBeenCalledWith('engine_info')
    expect(fetch).toHaveBeenCalledWith('http://127.0.0.1:4123/health', { headers: { authorization: 'Bearer t0k' } })
  })

  it('says why when the engine isn’t there', async () => {
    tauri.inApp = true
    tauri.invoke.mockRejectedValue('The engine didn’t say which port it’s on.')
    expect(await checkEngine()).toEqual({ state: 'failed', reason: 'The engine didn’t say which port it’s on.' })
  })

  it('says so when the engine refuses the token', async () => {
    tauri.inApp = true
    tauri.invoke.mockResolvedValue({ port: 4123, token: 'wrong' })
    vi.stubGlobal('fetch', vi.fn<typeof globalThis.fetch>().mockResolvedValue(new Response(null, { status: 401 })))
    expect(await checkEngine()).toEqual({ state: 'failed', reason: 'The engine answered 401.' })
  })
})
