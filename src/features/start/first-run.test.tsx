import { fireEvent, screen } from '@testing-library/react'
import { expect, it } from 'vitest'

import { renderApp } from '@/test/render'

// First run: welcome, sign in, the agent scan, then Missions. And Missions when there's no work, while it loads, and
// when it can't.

it('walks a new device from welcome to Missions', async () => {
  await renderApp('/', { firstRun: true })
  expect(await screen.findByRole('heading', { name: 'Welcome to AVEL' })).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Get started' }))
  fireEvent.click(await screen.findByRole('button', { name: 'Approve (demo)' }))
  expect(await screen.findByRole('heading', { name: 'Your coding agents' })).toBeTruthy()
  expect(await screen.findByText('Found · 2.4.1', {}, { timeout: 4000 })).toBeTruthy()
  expect(
    await screen.findByText('3 ready. Pick a driver and an advisor in the desk.', {}, { timeout: 4000 }),
  ).toBeTruthy()
  expect(screen.getAllByText('Not installed')).toHaveLength(2)
  fireEvent.click(screen.getByRole('button', { name: 'Continue' }))
  expect(await screen.findByRole('heading', { name: 'Missions' })).toBeTruthy()
})

it('offers the practice mission when there is no work', async () => {
  localStorage.setItem('avel.ade.device', 'signed-in')
  await renderApp('/?demo=empty')
  const link = await screen.findByRole('link', { name: 'Try the practice mission' })
  expect(link.getAttribute('href')).toBe('/missions/practice/M4')
})

it('shows Missions loading, and failing to load with a way to try again', async () => {
  localStorage.setItem('avel.ade.device', 'signed-in')
  await renderApp('/?demo=loading')
  expect((await screen.findByLabelText('Loading your missions')).getAttribute('aria-busy')).toBe('true')
})

it('says plainly when Missions can’t load', async () => {
  localStorage.setItem('avel.ade.device', 'signed-in')
  await renderApp('/?demo=error')
  expect(await screen.findByRole('alert')).toBeTruthy()
  expect(screen.getByRole('heading', { name: 'Couldn’t load your missions' })).toBeTruthy()
  expect(screen.getByRole('link', { name: 'Try again' })).toBeTruthy()
})
