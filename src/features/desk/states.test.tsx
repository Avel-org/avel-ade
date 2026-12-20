import { fireEvent, screen, within } from '@testing-library/react'
import { expect, it } from 'vitest'

import { renderApp } from '@/test/render'

// The desk's loading and error states, and the practice mission.

it('keeps the desk’s shape while the module opens', async () => {
  await renderApp('/missions/m-booking/M4?demo=loading')
  expect((await screen.findByRole('main', { name: 'Opening M4 Refunds' })).getAttribute('aria-busy')).toBe('true')
})

it('says the agent couldn’t start, in the pane, with what to do', async () => {
  await renderApp('/missions/m-booking/M4?demo=agent-failed')
  const pane = await screen.findByRole('region', { name: 'Agent' })
  expect(within(pane).getByRole('heading', { name: 'Iyo couldn’t start' })).toBeTruthy()
  expect(within(pane).getByRole('button', { name: 'Try again' })).toBeTruthy()
  // every mode is you and one agent: there's no working alone to fall back to
  expect(within(pane).queryByRole('button', { name: /Solo/ })).toBeNull()
})

it('tells a pre-flight that couldn’t run from one that failed', async () => {
  await renderApp('/missions/m-booking/M4?demo=preflight-error')
  await screen.findByRole('region', { name: 'Editor' })
  fireEvent.click(screen.getByRole('button', { name: 'Run pre-flight' }))
  fireEvent.mouseDown(await screen.findByRole('tab', { name: 'Pre-flight' }))
  expect(await screen.findByText(/Nothing was checked, so this isn’t a fail/)).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Run pre-flight' })).toBeTruthy() // no run is claimed
  fireEvent.click(screen.getByRole('button', { name: 'Run again' }))
  expect(await screen.findByText(/Pre-flight failed \(not verified\)/, {}, { timeout: 3000 })).toBeTruthy()
})

it('runs the practice mission on this device, and ends it without a receipt', async () => {
  await renderApp('/missions/practice/M4')
  expect(await screen.findByText('Practice mission, on this device only.')).toBeTruthy()
  // before pre-flight has passed, Hand back is in the palette
  fireEvent.keyDown(window, { key: 'k', ctrlKey: true })
  fireEvent.click(await screen.findByRole('option', { name: /Hand back/ }))
  const sheet = await screen.findByRole('dialog', { name: /Hand back M4/ })
  expect(within(sheet).getByText(/never gets a receipt and is never verified/)).toBeTruthy()
  expect(within(sheet).getByRole('button', { name: 'Finish practice' })).toBeTruthy()
})
