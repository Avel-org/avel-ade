import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { expect, it } from 'vitest'

import { renderApp } from '@/test/render'

const open = renderApp

it('offers two modes, both you and one agent: Pair and Agent drives', async () => {
  await open('/missions/m-booking/M4')
  const modes = await screen.findByRole('radiogroup', { name: 'Who drives' })
  expect(
    within(modes)
      .getAllByRole('radio')
      .map((r) => r.getAttribute('aria-label')),
  ).toEqual(['Pair', 'Agent drives'])
})

it('opens M4 in Pair from Missions', async () => {
  localStorage.setItem('avel.ade.device', 'signed-in')
  const router = await open('/')
  fireEvent.click(await screen.findByRole('link', { name: 'Open' }))
  expect(await screen.findByRole('navigation', { name: 'Breadcrumb' })).toBeTruthy()
  expect(router.state.location.pathname).toBe('/missions/m-booking/M4')
  expect(screen.getByRole('radio', { name: 'Pair' }).getAttribute('aria-checked')).toBe('true')
  expect(screen.getByRole('region', { name: 'Editor' })).toBeTruthy()
  expect(screen.getByRole('region', { name: 'Agent' })).toBeTruthy()
})

it('gives the code the room: workspace and output start closed, and open with Ctrl+B and Ctrl+J', async () => {
  await open('/missions/m-booking/M4')
  await screen.findByRole('region', { name: 'Editor' })
  expect(screen.queryByRole('region', { name: 'Workspace' })).toBeNull()
  expect(screen.queryByRole('tablist', { name: 'Output' })).toBeNull()
  fireEvent.keyDown(window, { key: 'b', ctrlKey: true })
  expect(await screen.findByRole('region', { name: 'Workspace' })).toBeTruthy()
  fireEvent.keyDown(window, { key: 'j', ctrlKey: true })
  expect(await screen.findByRole('tablist', { name: 'Output' })).toBeTruthy()
  fireEvent.keyDown(window, { key: 'b', ctrlKey: true })
  await waitFor(() => expect(screen.queryByRole('region', { name: 'Workspace' })).toBeNull())
})

it('the problems chip opens the output panel', async () => {
  await open('/missions/m-booking/M4')
  fireEvent.click(await screen.findByRole('button', { name: /1 problem/ }))
  expect(await screen.findByRole('tablist', { name: 'Output' })).toBeTruthy()
})

it('Agent drives: the mode is in the URL and the decision waits on you', async () => {
  await open('/missions/m-booking/M4?mode=agent')
  // the plan says it, and so does the presence's pill
  expect((await screen.findAllByText(/Waiting on you/)).length).toBe(2)
  expect(screen.getByRole('button', { name: 'Take over' })).toBeTruthy()
})

it('an unknown mode, or the old Solo, falls back to Pair', async () => {
  await open('/missions/m-booking/M4?mode=solo')
  expect((await screen.findByRole('radio', { name: 'Pair' })).getAttribute('aria-checked')).toBe('true')
})

it('Agent drives: answering the decision finishes the plan', async () => {
  await open('/missions/m-booking/M4?mode=agent')
  expect(await screen.findByText('2 of 4 done')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Use the built-in Date' }))
  expect(screen.queryByText(/Waiting on you/)).toBeNull()
  expect(await screen.findByText(/you chose use the built-in date/)).toBeTruthy()
  expect(await screen.findByText(/all 4 done/, {}, { timeout: 4000 })).toBeTruthy()
})

it('Pause holds the run, and Take over hands the module to you', async () => {
  const router = await open('/missions/m-booking/M4?mode=agent')
  fireEvent.click(await screen.findByRole('button', { name: 'Pause' }))
  expect(screen.getByRole('button', { name: 'Resume' })).toBeTruthy()
  expect(screen.getAllByText(/paused/).length).toBeGreaterThan(0)
  fireEvent.click(screen.getByRole('button', { name: 'Take over' }))
  await waitFor(() => expect(router.state.location.search).toEqual({ mode: 'pair' }))
})

it("the advisor's review is a block in the stream, opened in place", async () => {
  await open('/missions/m-booking/M4')
  const review = await screen.findByRole('listitem', { name: 'Brennan’s review' })
  expect(within(review).getByText(/agrees with the fix · 1 suggestion/)).toBeTruthy()
  fireEvent.click(within(review).getByRole('button', { name: 'Show review' }))
  expect(await within(review).findByRole('button', { name: 'Take it' })).toBeTruthy()
})

it('marks every run and check here as local, never verified', async () => {
  await open('/missions/m-booking/M4')
  const run = await screen.findByRole('listitem', { name: 'Test run' })
  expect(within(run).getByText('local · not verified')).toBeTruthy()
})

it('the docks answer to their keys: Ctrl+Alt+B the agent, Ctrl+\\ only the code, and Esc leaves', async () => {
  await open('/missions/m-booking/M4')
  expect(await screen.findByRole('region', { name: 'Agent' })).toBeTruthy()
  fireEvent.keyDown(window, { key: 'b', code: 'KeyB', ctrlKey: true, altKey: true })
  await waitFor(() => expect(screen.queryByRole('region', { name: 'Agent' })).toBeNull())
  fireEvent.keyDown(window, { key: 'b', code: 'KeyB', ctrlKey: true, altKey: true })
  expect(await screen.findByRole('region', { name: 'Agent' })).toBeTruthy()

  fireEvent.keyDown(window, { key: '\\', ctrlKey: true })
  await waitFor(() => expect(screen.queryByRole('region', { name: 'Agent' })).toBeNull())
  expect(screen.getByRole('button', { name: /^Only the code/ }).getAttribute('aria-pressed')).toBe('true')
  fireEvent.keyDown(window, { key: 'Escape' })
  expect(await screen.findByRole('region', { name: 'Agent' })).toBeTruthy()
})

it('each dock resizes from its own edge, by keys, and keeps its size', async () => {
  await open('/missions/m-booking/M4')
  await screen.findByRole('region', { name: 'Editor' })
  fireEvent.keyDown(window, { key: 'b', ctrlKey: true })
  const edge = await screen.findByRole('separator', { name: 'Resize the workspace' })
  expect(edge.getAttribute('aria-valuenow')).toBe('248')
  fireEvent.keyDown(edge, { key: 'ArrowRight' })
  expect(edge.getAttribute('aria-valuenow')).toBe('264')
  fireEvent.keyDown(edge, { key: 'End' })
  expect(edge.getAttribute('aria-valuenow')).toBe('420')
  await waitFor(() => expect(JSON.parse(localStorage.getItem('avel.ade.layout')!).size.workspace).toBe(420))
  fireEvent.keyDown(edge, { key: 'Enter' })
  expect(edge.getAttribute('aria-valuenow')).toBe('248')

  // the agent's stream sits left of the code and is resized from its right edge
  const agent = screen.getByRole('separator', { name: 'Resize the agent' })
  fireEvent.keyDown(agent, { key: 'ArrowRight', shiftKey: true })
  expect(agent.getAttribute('aria-valuenow')).toBe('664')
})

// Warp's window is the title, the work and the input. The desk is held to a budget of bars across the window: the
// title and the open files. The chips live under the input; only with the agent hidden do they take a thin bar.
it('keeps to a bar budget: the title and the open files, and one next step on top', async () => {
  const MAX_BARS = 2
  await open('/missions/m-booking/M4')
  await screen.findByRole('region', { name: 'Editor' })
  const bars = () => [...document.querySelectorAll<HTMLElement>('[data-bar]')].map((b) => b.dataset.bar)
  expect(bars()).toEqual(['title', 'files'])
  expect(bars().length).toBeLessThanOrEqual(MAX_BARS)
  fireEvent.keyDown(window, { key: 'j', ctrlKey: true })
  await screen.findByRole('tablist', { name: 'Output' })
  expect(bars().length).toBeLessThanOrEqual(MAX_BARS + 1)

  fireEvent.keyDown(window, { key: 'j', ctrlKey: true })
  fireEvent.keyDown(window, { key: '∫', code: 'KeyB', ctrlKey: true, altKey: true })
  await waitFor(() => expect(bars()).toEqual(['title', 'files']))
  // with the agent hidden, its presence floats over the code instead of a status bar
  expect(await screen.findByRole('button', { name: /^Agent status/ })).toBeTruthy()

  const top = screen.getByRole('banner', { name: 'Top bar' })
  expect(within(top).getByRole('button', { name: 'Run pre-flight' })).toBeTruthy()
  expect(within(top).queryByRole('button', { name: 'Hand back' })).toBeNull()
})

it('keeps the mission’s other sessions behind the module’s name', async () => {
  await open('/missions/m-booking/M4')
  fireEvent.click(await screen.findByRole('button', { name: /^M4 Refunds\. Other sessions/ }))
  const list = await screen.findByRole('list', { name: 'Sessions' })
  expect(
    within(list)
      .getByRole('link', { name: /M2 Booking API/ })
      .getAttribute('href'),
  ).toBe('/receipt/m-booking/M2')
})

it('folds the panel toggles into one Layout key that slides them open', async () => {
  await renderApp('/missions/m-booking/M4')
  const layout = await screen.findByRole('button', { name: 'Layout' })
  expect(layout.getAttribute('aria-expanded')).toBe('false')
  fireEvent.click(layout)
  expect(layout.getAttribute('aria-expanded')).toBe('true')
  const panels = screen.getByRole('group', { name: 'Panels' })
  expect(
    within(panels)
      .getAllByRole('button')
      .map((b) => b.getAttribute('aria-label')),
  ).toEqual(['Workspace (Ctrl+B)', 'Agent (Ctrl+Alt+B)', 'Output panel (Ctrl+J)', 'Only the code (Ctrl+\\)'])
  fireEvent.pointerDown(document.body)
  expect(layout.getAttribute('aria-expanded')).toBe('false')
})
