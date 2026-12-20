import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, expect, it } from 'vitest'

import { renderApp } from '@/test/render'

// The way in: sign in, pick a module, set up where its code lives.

beforeEach(() => localStorage.clear())

it('signs in, takes an open module, and is never dropped into another module’s desk', async () => {
  await renderApp('/')
  fireEvent.click(await screen.findByRole('button', { name: 'Approve (demo)' }))

  const mission = await screen.findByRole('region', { name: 'Northwind booking' })
  expect(within(mission).getByText('Dana, on another device')).toBeTruthy()
  expect(within(mission).getByText('2 of 5 handed back')).toBeTruthy()
  fireEvent.click(within(mission).getByRole('link', { name: 'Take it…' }))

  expect(await screen.findByRole('heading', { name: 'Take M5 Refund emails' })).toBeTruthy()
  fireEvent.click(screen.getByRole('radio', { name: 'Cloud workspace' }))
  fireEvent.click(screen.getByRole('button', { name: 'Take the module' }))
  // M5 has no desk in the demo: it says so and offers both ways out, instead of opening M4's desk as if it were M5's
  expect(await screen.findByRole('link', { name: 'Back to missions' }, { timeout: 4000 })).toBeTruthy()
  expect(screen.queryByRole('link', { name: 'Open the desk' })).toBeNull()
  fireEvent.click(screen.getByRole('link', { name: 'Open M4 instead' }))
  expect(await screen.findByRole('region', { name: 'Editor' })).toBeTruthy()
})

it('says when there is no work yet', async () => {
  localStorage.setItem('avel.ade.device', 'signed-in')
  await renderApp('/?demo=empty')
  expect(await screen.findByRole('heading', { name: 'No work yet' })).toBeTruthy()
})

it('shows a desk-wide state as a banner', async () => {
  await renderApp('/missions/m-booking/M4?demo=lease-lost')
  expect((await screen.findByRole('alert')).textContent).toMatch(/no longer driving M4/)
})

it('a one-way decision asks once more before it goes ahead', async () => {
  await renderApp('/missions/m-booking/M4?mode=agent')
  fireEvent.click(await screen.findByRole('button', { name: 'Allow it…' }))
  const dialog = await screen.findByRole('dialog', { name: 'Add date-fns 4.1?' })
  fireEvent.click(within(dialog).getByRole('button', { name: 'Allow it' }))
  await waitFor(() => expect(screen.queryByRole('button', { name: 'Allow it…' })).toBeNull())
})

it('sets up a coding agent after testing it', async () => {
  await renderApp('/missions/m-booking/M4?demo=no-agents')
  fireEvent.click(await screen.findByRole('button', { name: 'Add a coding agent…' }))
  const sheet = await screen.findByRole('dialog', { name: 'Settings' })
  fireEvent.click(within(sheet).getByRole('button', { name: 'Set up…' }))
  const form = within(sheet).getByRole('form', { name: 'Add a coding agent' })
  expect((within(form).getByRole('button', { name: 'Add' }) as HTMLButtonElement).disabled).toBe(true)
  fireEvent.click(within(form).getByRole('button', { name: 'Test it' }))
  await within(form).findByText(/It answered in 1\.2 s/, {}, { timeout: 2000 })
  fireEvent.click(within(form).getByRole('button', { name: 'Add' }))
  expect(await within(sheet).findByText('READY')).toBeTruthy()
})

it('a link that leads nowhere says so and offers a way out', async () => {
  localStorage.setItem('avel.ade.device', 'signed-in')
  await renderApp('/no/such/page')
  expect(await screen.findByRole('heading', { name: 'This page doesn’t exist' })).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Back' })).toBeTruthy()
  expect(screen.getByRole('link', { name: 'Go to missions' }).getAttribute('href')).toBe('/')
})
