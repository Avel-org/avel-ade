import { fireEvent, screen, within } from '@testing-library/react'
import { expect, it } from 'vitest'

import { renderApp } from '@/test/render'

// The agent panel as threads: the driver's opens first, each helper has its own, and the team's has everyone on one
// rail, the package first, helpers branching off the driver's line.

const desk = async () => {
  await renderApp('/missions/m-booking/M4')
  return screen.findByRole('region', { name: 'Agent' })
}
const workspace = () => {
  fireEvent.keyDown(window, { key: 'b', ctrlKey: true })
  return screen.findByRole('region', { name: 'Workspace' })
}

it('opens on the driver’s thread, with the desk’s own entries in the story', async () => {
  const pane = await desk()
  expect(within(pane).getByRole('heading', { name: 'Iyo’s thread' })).toBeTruthy()
  expect(within(pane).getAllByRole('listitem')[0]!.getAttribute('aria-label')).toBe('Given to Iyo')
  expect(within(pane).getByRole('listitem', { name: 'Test run' })).toBeTruthy()
  expect(within(pane).getByRole('listitem', { name: 'Boundary' })).toBeTruthy()
  // the review of the driver's change is in its thread too
  expect(within(pane).getByRole('listitem', { name: 'Brennan’s review' })).toBeTruthy()
  expect(within(pane).getByRole('listitem', { name: 'Iyo: waiting on you' })).toBeTruthy()
})

it('opens the team thread with the package and the team, and folds a finished branch', async () => {
  const pane = await desk()
  fireEvent.keyDown(window, { key: '0', code: 'Digit0', altKey: true })
  expect(await within(pane).findByRole('heading', { name: 'Team thread' })).toBeTruthy()
  expect(within(pane).getAllByRole('listitem')[0]!.getAttribute('aria-label')).toBe('Dispatched by the factory')
  const team = within(pane).getByRole('group', { name: 'Team' })
  expect(within(team).getAllByRole('button')).toHaveLength(4)
  expect(within(pane).queryByText(/stores every time in UTC/)).toBeNull()
  fireEvent.click(within(pane).getAllByRole('button', { name: 'Show' })[0]!)
  expect(within(pane).getByText(/stores every time in UTC/)).toBeTruthy()
  // opening an agent from the team bar
  fireEvent.click(within(team).getByRole('button', { name: /^Axis,/ }))
  expect(within(pane).getByRole('heading', { name: 'Axis’s thread' })).toBeTruthy()
  expect(within(pane).getByRole('listitem', { name: 'Iyo asked Axis' })).toBeTruthy()
})

it('lists a thread per agent in the workspace, under its worktree', async () => {
  await desk()
  const ws = await workspace()
  expect(
    within(ws)
      .getByRole('button', { name: /^Iyo, builds it, waiting on you/ })
      .getAttribute('aria-current'),
  ).toBe('page')
  const brennan = within(ws).getByRole('button', { name: /^Brennan, checks it against the plan/ })
  fireEvent.click(brennan)
  expect(brennan.getAttribute('aria-current')).toBe('page')
  const pane = screen.getByRole('region', { name: 'Agent' })
  expect(within(pane).getByRole('heading', { name: 'Brennan’s thread' })).toBeTruthy()
  expect(within(pane).getByText('m4-refunds-review')).toBeTruthy()
  expect(within(pane).getByRole('listitem', { name: 'Given to Brennan' })).toBeTruthy()
  // only Brennan's side, and who drives isn't Brennan's to switch
  expect(within(pane).queryByText(/stores every time in UTC/)).toBeNull()
  expect(within(pane).queryByRole('group', { name: 'Who drives' })).toBeNull()
  fireEvent.click(within(pane).getByRole('button', { name: 'Team thread' }))
  expect(within(pane).getByRole('heading', { name: 'Team thread' })).toBeTruthy()
})

it('jumps between threads with Alt and a number', async () => {
  const pane = await desk()
  fireEvent.keyDown(window, { key: '2', code: 'Digit2', altKey: true })
  expect(await within(pane).findByRole('heading', { name: 'Brennan’s thread' })).toBeTruthy()
  expect(within(pane).getByRole('combobox', { name: 'Brennan’s model' })).toBeTruthy()
  fireEvent.keyDown(window, { key: '1', code: 'Digit1', altKey: true })
  expect(await within(pane).findByRole('heading', { name: 'Iyo’s thread' })).toBeTruthy()
})

it('offers replies, and quotes an entry you reply to', async () => {
  const pane = await desk()
  const input = within(pane).getByRole('textbox') as HTMLTextAreaElement
  fireEvent.click(within(within(pane).getByRole('group', { name: 'Suggested replies' })).getAllByRole('button')[0]!)
  expect(input.value).toBe('Why getTime() and not a date library?')
  fireEvent.change(input, { target: { value: '' } })
  const said = within(pane).getAllByRole('listitem', { name: 'Iyo' })[0]!
  fireEvent.click(within(said).getByRole('button', { name: 'Reply' }))
  expect(input.value).toMatch(/^> canRefund compares calendar days/)
})

it('links the files an agent names, and marks what you haven’t read', async () => {
  await desk()
  const ws = await workspace()
  fireEvent.click(within(ws).getByRole('button', { name: /^Axis, reviews the server side, done, 2 new/ }))
  expect(within(ws).getByRole('button', { name: /^Axis, reviews the server side, done: / })).toBeTruthy()
  const pane = screen.getByRole('region', { name: 'Agent' })
  fireEvent.click(within(pane).getByRole('button', { name: 'bookings/types.ts' }))
  expect(await screen.findByText(/types\.ts isn’t in this demo/)).toBeTruthy()
})

it('puts what you send in the thread, and keeps each thread’s draft', async () => {
  const pane = await desk()
  const input = () => within(pane).getByRole('textbox') as HTMLTextAreaElement
  fireEvent.change(input(), { target: { value: 'Is 23:59 covered?' } })
  fireEvent.submit(input().closest('form')!)
  const mine = within(pane).getAllByRole('listitem', { name: 'You' }).at(-1)!
  expect(within(mine).getByText('Is 23:59 covered?')).toBeTruthy()
  expect(within(mine).getByText(/agents don’t answer/)).toBeTruthy()
  // a half-typed message waits in its thread
  fireEvent.change(input(), { target: { value: 'half a thought' } })
  fireEvent.keyDown(window, { key: '2', code: 'Digit2', altKey: true })
  await within(pane).findByRole('heading', { name: 'Brennan’s thread' })
  expect(input().value).toBe('')
  fireEvent.keyDown(window, { key: '1', code: 'Digit1', altKey: true })
  await within(pane).findByRole('heading', { name: 'Iyo’s thread' })
  expect(input().value).toBe('half a thought')
})

it('offers the agents after @ in the team thread, and writes to the one you pick', async () => {
  const pane = await desk()
  fireEvent.keyDown(window, { key: '0', code: 'Digit0', altKey: true })
  await within(pane).findByRole('heading', { name: 'Team thread' })
  const input = within(pane).getByRole('combobox', { name: /@ an agent/ }) as HTMLTextAreaElement
  fireEvent.change(input, { target: { value: 'Can you check this @Br' } })
  const list = within(pane).getByRole('listbox', { name: 'Agents' })
  expect(
    within(list)
      .getAllByRole('option')
      .map((o) => o.textContent),
  ).toEqual(['Brennanadvises'])
  fireEvent.keyDown(input, { key: 'Enter' })
  expect(input.value).toBe('Can you check this @Brennan ')
  expect(within(pane).getByRole('combobox', { name: 'Send to' }).textContent).toContain('Brennan')
})

it('steps through threads with Alt+arrows, opens a speaker’s thread, and marks where the new entries start', async () => {
  const pane = await desk()
  fireEvent.keyDown(window, { key: 'ArrowDown', altKey: true })
  expect(await within(pane).findByRole('heading', { name: 'Brennan’s thread' })).toBeTruthy()
  // Brennan had one entry you hadn't read
  expect(within(pane).getByRole('listitem', { name: 'New' })).toBeTruthy()
  fireEvent.keyDown(window, { key: 'ArrowUp', altKey: true })
  fireEvent.keyDown(window, { key: 'ArrowUp', altKey: true })
  expect(await within(pane).findByRole('heading', { name: 'Team thread' })).toBeTruthy()
  fireEvent.click(within(pane).getAllByRole('button', { name: 'Show' })[0]!)
  fireEvent.click(within(pane).getByRole('button', { name: 'Open Axis’s thread' }))
  expect(within(pane).getByRole('heading', { name: 'Axis’s thread' })).toBeTruthy()
})

it('brings back what you sent with ↑, and says which threads hold a draft', async () => {
  const pane = await desk()
  const input = () => within(pane).getByRole('textbox') as HTMLTextAreaElement
  fireEvent.change(input(), { target: { value: 'Run the refunds tests again' } })
  fireEvent.submit(input().closest('form')!)
  expect(input().value).toBe('')
  fireEvent.keyDown(input(), { key: 'ArrowUp' })
  expect(input().value).toBe('Run the refunds tests again')
  // leave it half-typed: the list says Iyo's thread has a draft
  const ws = await workspace()
  fireEvent.keyDown(window, { key: '2', code: 'Digit2', altKey: true })
  await within(pane).findByRole('heading', { name: 'Brennan’s thread' })
  expect(within(ws).getByRole('button', { name: /^Iyo, builds it, .*, draft:/ })).toBeTruthy()
  expect(within(ws).queryByRole('button', { name: /^Brennan, .*draft/ })).toBeNull()
})

it('says what each agent does in the @ list', async () => {
  const pane = await desk()
  fireEvent.keyDown(window, { key: '0', code: 'Digit0', altKey: true })
  await within(pane).findByRole('heading', { name: 'Team thread' })
  fireEvent.change(within(pane).getByRole('combobox', { name: /@ an agent/ }), { target: { value: '@' } })
  const list = within(pane).getByRole('listbox', { name: 'Agents' })
  expect(
    within(list)
      .getAllByRole('option')
      .map((o) => o.textContent),
  ).toEqual(['Iyodrives', 'Brennanadvises', 'Axisreviews the server side', 'Riggwrites the tests'])
})

it('follows a new driver: its thread opens, the list and the team input name it', async () => {
  const pane = await desk()
  fireEvent.click(within(pane).getByRole('button', { name: /Talking to Iyo/ }))
  const pad = await screen.findByRole('dialog', { name: 'Driver and advisor' })
  fireEvent.click(within(pad).getByRole('radio', { name: /Brennan/ }))
  expect(await within(pane).findByRole('heading', { name: 'Brennan’s thread' })).toBeTruthy()
  fireEvent.keyDown(document.activeElement ?? window, { key: 'Escape' })
  const ws = await workspace()
  expect(
    within(ws).getByRole('button', { name: /^Brennan, checks it against the plan, (working|waiting on you)/ }),
  ).toBeTruthy()
  expect(within(ws).getByRole('button', { name: /^Iyo, builds it, working/ })).toBeTruthy()
  fireEvent.click(within(ws).getByRole('button', { name: /^Team thread/ }))
  expect(within(pane).getByRole('combobox', { name: 'Ask Brennan, or @ an agent' })).toBeTruthy()
})

it('closes the @ list with Esc and keeps what you typed', async () => {
  const pane = await desk()
  fireEvent.keyDown(window, { key: '0', code: 'Digit0', altKey: true })
  const input = (await within(pane).findByRole('combobox', { name: /@ an agent/ })) as HTMLTextAreaElement
  fireEvent.change(input, { target: { value: 'ping @' } })
  expect(input.getAttribute('aria-expanded')).toBe('true')
  fireEvent.keyDown(input, { key: 'Escape' })
  expect(within(pane).queryByRole('listbox', { name: 'Agents' })).toBeNull()
  expect(input.getAttribute('aria-expanded')).toBe('false')
  expect(input.value).toBe('ping @')
})

it('leaves the thread keys alone while a dialog is open', async () => {
  const pane = await desk()
  fireEvent.click(within(pane).getByRole('button', { name: /Talking to Iyo/ }))
  await screen.findByRole('dialog', { name: 'Driver and advisor' })
  fireEvent.keyDown(window, { key: '2', code: 'Digit2', altKey: true })
  expect(within(pane).getByRole('heading', { name: 'Iyo’s thread' })).toBeTruthy()
})
