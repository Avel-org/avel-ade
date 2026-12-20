import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { expect, it } from 'vitest'

import { renderApp } from '@/test/render'

const open = renderApp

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

it('the status bar opens the output panel', async () => {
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

it('an unknown mode falls back to Pair', async () => {
  await open('/missions/m-booking/M4?mode=nonsense')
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
  await waitFor(() => expect(router.state.location.search).toEqual({ mode: 'solo' }))
})

it("the advisor's review is a card in the driver's thread and a tab of its own", async () => {
  await open('/missions/m-booking/M4')
  fireEvent.click(await screen.findByRole('button', { name: 'Open review' }))
  expect(await screen.findByText('Agrees with the fix')).toBeTruthy()
  expect(screen.getByRole('tab', { name: /Brennan/ }).getAttribute('aria-selected')).toBe('true')
})

it('suggested questions show only while the composer is empty', async () => {
  await open('/missions/m-booking/M4')
  expect(await screen.findByRole('button', { name: 'Why did run 3 fail?' })).toBeTruthy()
  fireEvent.change(screen.getByRole('textbox', { name: 'Ask Iyo about this module' }), { target: { value: 'hi' } })
  expect(screen.queryByRole('button', { name: 'Why did run 3 fail?' })).toBeNull()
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

  const agent = screen.getByRole('separator', { name: 'Resize the agent' })
  fireEvent.keyDown(agent, { key: 'ArrowLeft', shiftKey: true }) // toward the outside: wider
  expect(agent.getAttribute('aria-valuenow')).toBe('404')
})

it('keeps to a bar budget: the title, the open files and the status, and one next step on top', async () => {
  const MAX_BARS = 3
  await open('/missions/m-booking/M4')
  await screen.findByRole('region', { name: 'Editor' })
  const bars = () => [...document.querySelectorAll<HTMLElement>('[data-bar]')].map((b) => b.dataset.bar)
  expect(bars()).toEqual(['title', 'files', 'status'])
  expect(bars().length).toBeLessThanOrEqual(MAX_BARS)
  fireEvent.keyDown(window, { key: 'j', ctrlKey: true })
  await screen.findByRole('tablist', { name: 'Output' })
  expect(bars().length).toBeLessThanOrEqual(MAX_BARS + 1)

  const top = screen.getByRole('banner', { name: 'Top bar' })
  expect(within(top).getByRole('button', { name: 'Run pre-flight' })).toBeTruthy()
  expect(within(top).queryByRole('button', { name: 'Hand back' })).toBeNull()
})
