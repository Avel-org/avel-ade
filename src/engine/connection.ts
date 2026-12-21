import { CONTRACT_VERSION } from '@avel/engine-contract'
import { invoke, isTauri } from '@tauri-apps/api/core'

import { createEngineClient, type EngineClient } from './client'
import { readFailure } from './errors'

// How the UI reaches the engine. In the desktop app the shell starts the engine and hands over its port and a token
// made for this launch (src-tauri/src/lib.rs); in a browser there's no engine, and the UI runs on demo data. The token
// is kept in memory only: never in storage, never in a URL. Calls go through the typed client (client.ts).

export interface EngineInfo {
  port: number
  token: string
}

export type EngineStatus =
  | { state: 'browser' }
  | { state: 'connecting' }
  | { state: 'connected'; port: number; engine: string; version: string; factoryToken: boolean }
  /** the engine serves another contract than this UI was built against: one of them needs updating */
  | { state: 'outdated'; engine: string; served: string; expected: string }
  | { state: 'failed'; reason: string }

let info: Promise<EngineInfo> | null = null
let client: Promise<EngineClient> | null = null

/** The engine's port and token, from the shell (asked once per launch); null outside the desktop app. */
export function engineInfo(): Promise<EngineInfo> | null {
  if (!isTauri()) return null
  info ??= invoke<EngineInfo>('engine_info')
  return info
}

/** The engine's API for this launch; null outside the desktop app. */
export function engineClient(): Promise<EngineClient> | null {
  const pending = engineInfo()
  if (!pending) return null
  client ??= pending.then((i) => createEngineClient(i))
  return client
}

/** Ask the engine whether it's there, with the launch token, and whether it serves the contract this UI expects. */
export async function checkEngine(fetch?: typeof globalThis.fetch): Promise<EngineStatus> {
  const pending = engineInfo()
  if (!pending) return { state: 'browser' }
  try {
    const launch = await pending
    const health = await createEngineClient(launch, fetch).engine.health()
    if (health.contract !== CONTRACT_VERSION) {
      return { state: 'outdated', engine: health.version, served: health.contract, expected: CONTRACT_VERSION }
    }
    return {
      state: 'connected',
      port: launch.port,
      engine: health.engine,
      version: health.version,
      factoryToken: health.factoryToken,
    }
  } catch (e) {
    return { state: 'failed', reason: readFailure(e).message }
  }
}

/** For tests: forget the asked-for info. */
export const resetEngineInfo = () => {
  info = null
  client = null
}
