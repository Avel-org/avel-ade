import { fireEvent, screen, within } from '@testing-library/react'
import { beforeEach, expect, it } from 'vitest'

import { renderApp } from '@/test/render'

// The screens behind every engine call: changes and commit, the terminal prompt, roles, review actions, receipts,
// asking about the advisory hidden tests, asking for a lease, this device, protected files and what agents reach.

beforeEach(() => localStorage.clear())

async function open(url?: string) {
  await renderApp(url)
  await screen.findByRole('region', { name: 'Editor' })
}

const command = async (name: RegExp) => {
  fireEvent.keyDown(window, { key: 'k', ctrlKey: true })
  fireEvent.click(await screen.findByRole('option', { name }))
}

const outputTab = async (name: string) => {
  fireEvent.click(screen.getByRole('button', { name: 'Run pre-flight' })) // opens the output panel
  const tabs = await screen.findByRole('tablist', { name: 'Output' })
  fireEvent.mouseDown(within(tabs).getByRole('tab', { name: new RegExp('^' + name) }))
}

it('shows the change as a diff and commits it', async () => {
  await open()
  await command(/Accept Iyo’s suggestion/)
  await outputTab('Changes')
  expect((await screen.findAllByText(/added:/)).length).toBe(2)
  fireEvent.click(screen.getByRole('button', { name: 'Commit' }))
  expect(await screen.findByText(/Sending it to the module branch/)).toBeTruthy()
  expect(await screen.findByText(/committed and on the module branch/, {}, { timeout: 3000 })).toBeTruthy()
})

it('keeps a commit queued for the branch while the factory is unreachable', async () => {
  await open('/missions/m-booking/M4?demo=offline')
  await command(/Accept Iyo’s suggestion/)
  await outputTab('Changes')
  fireEvent.click(await screen.findByRole('button', { name: 'Commit' }))
  expect(await screen.findByText(/waiting to go to the module branch/)).toBeTruthy()
})

it('marks protected files from the work order, the same list Gate 3 uses', async () => {
  localStorage.setItem('avel.ade.layout', JSON.stringify({ workspace: true, output: false, agent: true }))
  await open()
  const files = await screen.findByRole('list', { name: 'Files' })
  const tests = within(files).getByRole('button', { name: 'tests' })
  if (tests.getAttribute('aria-expanded') !== 'true') fireEvent.click(tests)
  const testsFolder = tests.closest('li')!
  const refunds = await within(testsFolder).findByRole('button', { name: 'refunds' })
  if (refunds.getAttribute('aria-expanded') !== 'true') fireEvent.click(refunds)
  const spec = await within(testsFolder).findByRole('button', { name: /window\.spec\.ts/ })
  expect(within(spec).getByLabelText('protected')).toBeTruthy()
})

it('says what agents can reach, and that the factory isn’t one of them', async () => {
  await open()
  await command(/Settings/)
  const sheet = await screen.findByRole('dialog', { name: 'Settings' })
  fireEvent.mouseDown(within(sheet).getByRole('tab', { name: 'Coding agents' }))
  expect(await within(sheet).findByRole('heading', { name: 'What agents can reach' })).toBeTruthy()
  expect(within(sheet).getByText('Not the factory')).toBeTruthy()
  expect(within(sheet).getByText(/without AVEL’s fencing token is refused/)).toBeTruthy()
})

it('runs a command typed in the terminal', async () => {
  await open()
  await outputTab('Terminal')
  const prompt = await screen.findByRole('textbox', { name: /Run a command/ })
  fireEvent.change(prompt, { target: { value: 'git status' } })
  fireEvent.submit(prompt.closest('form')!)
  expect(await screen.findByText('On branch m4-refunds')).toBeTruthy()
})

it('swaps who drives and who advises', async () => {
  await open()
  fireEvent.click(screen.getByRole('button', { name: 'Driver and advisor' }))
  const pad = await screen.findByRole('dialog', { name: 'Driver and advisor' })
  fireEvent.click(within(pad).getByRole('radio', { name: /Brennan/ }))
  const tabs = await screen.findByRole('tablist', { name: 'Agents on this module' })
  expect(within(tabs).getByRole('tab', { name: /Brennan driver/ })).toBeTruthy()
  expect(within(tabs).getByRole('tab', { name: /Iyo advisor/ })).toBeTruthy()
})

it('takes the advisor’s suggestion, and can undo it', async () => {
  await open()
  fireEvent.mouseDown(screen.getByRole('tab', { name: /Brennan advisor/ }))
  fireEvent.click(await screen.findByRole('button', { name: 'Take it' }))
  expect(await screen.findByText('Sent to Iyo.')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Undo' }))
  expect(await screen.findByRole('button', { name: 'Dismiss' })).toBeTruthy()
})

it('asks about the advisory hidden tests, from a budget for the module’s life', async () => {
  await open()
  await outputTab('Pre-flight')
  expect(screen.getByText('2 of 2 questions left for this module')).toBeTruthy()
  fireEvent.click(await screen.findByRole('button', { name: 'Ask the factory' }))
  expect(await screen.findByText(/Not all advisory hidden tests pass/, {}, { timeout: 3000 })).toBeTruthy()
  expect(screen.getByText('1 of 2 questions left for this module')).toBeTruthy()
})

it('revokes another device in Settings › This device', async () => {
  await open()
  await command(/Settings/)
  const sheet = await screen.findByRole('dialog', { name: 'Settings' })
  fireEvent.mouseDown(within(sheet).getByRole('tab', { name: 'This device' }))
  const laptop = (await within(sheet).findByText('Work laptop')).closest('li')!
  fireEvent.click(within(laptop).getByRole('button', { name: 'Revoke' }))
  expect(within(laptop).getByText(/Revoked · signs out/)).toBeTruthy()
})

it('opens the receipt of a module handed back before', async () => {
  await renderApp('/receipt/m-booking/M2')
  expect(await screen.findByRole('heading', { name: 'Receipt for M2 Booking API' })).toBeTruthy()
  expect(await screen.findByRole('button', { name: /Check the proof/ }, { timeout: 3000 })).toBeTruthy()
})

it('asks the holder of a taken module for it', async () => {
  localStorage.setItem('avel.ade.device', 'signed-in')
  await renderApp('/')
  fireEvent.click(await screen.findByRole('button', { name: 'Ask Dana…' }))
  const dialog = await screen.findByRole('dialog', { name: 'Ask Dana for M3' })
  fireEvent.click(within(dialog).getByRole('button', { name: 'Ask Dana' }))
  expect(await screen.findByText('Asked Dana · waiting for an answer')).toBeTruthy()
})
