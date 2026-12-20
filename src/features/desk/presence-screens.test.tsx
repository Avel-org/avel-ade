import { fireEvent, screen, within } from '@testing-library/react'
import { beforeEach, expect, it } from 'vitest'

import { renderApp } from '@/test/render'

// The parts taken from the MIOSA study, in AVEL's instrument look: the presence (the A and the LED ring), the keypad
// picker, the YOU lamp and its drawer, and Settings › Appearance's test panel and Motion setting.

beforeEach(() => {
  localStorage.clear()
  delete document.documentElement.dataset.motion
})

async function open(url?: string) {
  await renderApp(url)
  await screen.findByRole('region', { name: 'Editor' })
}

it('says what the driver is doing in one quiet line under the stream, in words', async () => {
  await open('/missions/m-booking/M4?mode=agent')
  const line = (await screen.findAllByText(/Waiting on you · 1 decision/)).find((e) => e.closest('output'))
  expect(line).toBeTruthy() // a status region, read out when it changes
})

it('shows what needs you as a chip under the input, and lists it by scope', async () => {
  await open()
  fireEvent.click(screen.getByRole('button', { name: '2 need you' }))
  const drawer = await screen.findByRole('dialog', { name: 'Needs you' })
  expect(within(drawer).getByText('Iyo’s suggestion in window.ts')).toBeTruthy()
  expect(within(drawer).getByText(/Iyo tried to change/)).toBeTruthy()
  // Closed, for the whole mission: the modules handed back, with their receipts.
  fireEvent.click(within(drawer).getByRole('radio', { name: 'This mission' }))
  fireEvent.mouseDown(within(drawer).getByRole('tab', { name: /Closed/ }))
  expect(await within(drawer).findByText('M2 Booking API')).toBeTruthy()
  expect(within(drawer).getAllByRole('link', { name: 'Receipt' }).length).toBe(2)
})

it('picks a model for the driver from the keypad', async () => {
  await open()
  fireEvent.click(screen.getByRole('button', { name: /Talking to Iyo/ }))
  const pad = await screen.findByRole('dialog', { name: 'Driver and advisor' })
  fireEvent.click(within(pad).getByRole('radio', { name: 'Opus 5.5' }))
  expect(await screen.findByText('Iyo uses Opus 5.5 from the next checkpoint.')).toBeTruthy()
  expect((within(pad).getByRole('radio', { name: 'Opus 5.5' }) as HTMLInputElement).checked).toBe(true)
})

it('keeps the advisor from being the driver', async () => {
  await open()
  fireEvent.click(screen.getByRole('button', { name: /Talking to Iyo/ }))
  const pad = await screen.findByRole('dialog', { name: 'Driver and advisor' })
  fireEvent.click(within(pad).getByRole('radio', { name: /Advisor/ }))
  expect((within(pad).getByRole('radio', { name: /Iyo/ }) as HTMLInputElement).disabled).toBe(true)
  fireEvent.click(within(pad).getByRole('radio', { name: /Nobody/ }))
  expect(await screen.findByText('No advisor now.')).toBeTruthy()
})

it('shows the test panel and sets Motion in Settings › Appearance', async () => {
  await open()
  fireEvent.keyDown(window, { key: 'k', ctrlKey: true })
  fireEvent.click(await screen.findByRole('option', { name: /Settings/ }))
  const sheet = await screen.findByRole('dialog', { name: 'Settings' })
  expect(within(sheet).getByRole('heading', { name: 'TEST PANEL' })).toBeTruthy()
  fireEvent.click(within(sheet).getByRole('radio', { name: 'Still' }))
  expect(document.documentElement.dataset.motion).toBe('still')
  expect(localStorage.getItem('avel.ade.motion')).toBe('still')
  fireEvent.click(within(sheet).getByRole('radio', { name: 'Image' }))
  expect(document.documentElement.dataset.glass).toBe('wallpaper')
  // About half the picture shows at the default strength, and the quieter colours are lifted on <body> while it's on.
  const scrim = Number(document.documentElement.style.getPropertyValue('--scrim'))
  expect(scrim).toBeGreaterThanOrEqual(0.37)
  expect(scrim).toBeLessThan(0.5)
  expect(document.body.style.getPropertyValue('--dim')).toMatch(/^#[0-9A-F]{6}$/)
  expect(within(sheet).getByRole('button', { name: /Fit the theme/ })).toBeTruthy()
  fireEvent.click(within(sheet).getByRole('radio', { name: 'Solid' }))
  expect(document.documentElement.dataset.glass).toBeUndefined()
})
