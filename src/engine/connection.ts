import { invoke, isTauri } from '@tauri-apps/api/core'

// How the UI reaches the engine. In the desktop app the shell starts the engine and hands over its port and a token
// made for this launch (src-tauri/src/lib.rs); in a browser there's no engine, and the UI runs on demo data. The token
// is kept in memory only: never in storage, never in a URL.

export interface EngineInfo {
  port: number
  token: string
}

export type EngineStatus =
  | { state: 'browser' }
  | { state: 'connecting' }
  | { state: 'connected'; port: number; engine: string; factoryToken: boolean }
  | { state: 'failed'; reason: string }

let info: Promise<EngineInfo> | null = null

/** The engine's port and token, from the shell (asked once per launch); null outside the desktop app. */
export function engineInfo(): Promise<EngineInfo> | null {
  if (!isTauri()) return null
  info ??= invoke<EngineInfo>('engine_info')
  return info
}

/** Ask the engine whether it's there, with the launch token. */
export async function checkEngine(): Promise<EngineStatus> {
  const pending = engineInfo()
  if (!pending) return { state: 'browser' }
  try {
    const { port, token } = await pending
    const res = await fetch(`http://127.0.0.1:${port}/health`, { headers: { authorization: `Bearer ${token}` } })
    if (!res.ok) return { state: 'failed', reason: `The engine answered ${res.status}.` }
    const body = (await res.json()) as { engine: string; factoryToken: boolean }
    return { state: 'connected', port, engine: body.engine, factoryToken: body.factoryToken }
  } catch (e) {
    return { state: 'failed', reason: typeof e === 'string' ? e : e instanceof Error ? e.message : 'Unknown error.' }
  }
}

/** For tests: forget the asked-for info. */
export const resetEngineInfo = () => {
  info = null
}
