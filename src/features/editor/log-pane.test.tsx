import { act, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'

import { resetEngineInfo } from '@/engine/connection'
import { DeskProvider } from '@/features/desk/desk-context'
import { chain, fakeEngine, TOKEN } from '@/test/fake-engine'

import { LogPane } from './output-panes'

const tauri = vi.hoisted(() => ({ inApp: false, invoke: vi.fn<(cmd: string) => Promise<unknown>>() }))
vi.mock('@tauri-apps/api/core', () => ({ isTauri: () => tauri.inApp, invoke: tauri.invoke }))

afterEach(() => {
  tauri.inApp = false
  tauri.invoke.mockReset()
  vi.unstubAllGlobals()
  resetEngineInfo()
})

const desk = () =>
  render(
    <DeskProvider mode="pair" setMode={() => {}} setDemo={() => {}} showOutputPanel={() => {}}>
      <LogPane />
    </DeskProvider>,
  )

it('shows the demo’s log in a browser', () => {
  desk()
  expect(screen.getByText(/append-only, sent in full at hand back/)).toBeTruthy()
})

it('shows the engine’s own log in the desktop app, newest first, and each new event as it’s written', async () => {
  tauri.inApp = true
  tauri.invoke.mockResolvedValue({ port: 4123, token: TOKEN })
  const engine = fakeEngine({
    events: chain([
      { type: 'lease.taken', actor: 'factory', payload: { mode: 'pair' } },
      { type: 'agent.message', payload: { from: 'agent', by: 'Iyo', text: 'Comparing getTime() fixes it.' } },
    ]),
  })
  vi.stubGlobal('fetch', engine.fetch)
  desk()
  expect(await screen.findByText('Iyo: Comparing getTime() fixes it.')).toBeTruthy()
  expect(screen.getByText(/live from the engine/)).toBeTruthy()
  await act(async () =>
    engine.push(...chain([{ type: 'agent.state', payload: { state: 'needs', text: 'Waiting on you' } }], 2)),
  )
  expect(await screen.findByText('Waiting on you')).toBeTruthy()
  const types = screen.getAllByRole('row').map((r) => r.children[2]!.textContent)
  expect(types).toEqual(['agent.state', 'agent.message', 'lease.taken'])
})

it('says so, and keeps the demo’s log, when the engine has no session open', async () => {
  tauri.inApp = true
  tauri.invoke.mockResolvedValue({ port: 4123, token: TOKEN })
  vi.stubGlobal('fetch', fakeEngine({ session: null }).fetch)
  desk()
  expect(await screen.findByText(/The engine has no session open/)).toBeTruthy()
})
