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

it('shows what the driver is doing in the presence pill, in words', async () => {
  await open('/missions/m-booking/M4?mode=agent')
  const pill = (await screen.findAllByText('Waiting on you · 1 decision'))[0]
  expect(pill.closest('output')).toBeTruthy() // a status region, read out once
  expect(document.querySelector('[data-slot="avel-a"][data-state="needs"]')).toBeTruthy()
  expect(document.querySelector('[data-slot="led-ring"][data-state="needs"]')).toBeTruthy()
})

it('lights the YOU lamp and lists what needs you, by scope', async () => {
  await open()
  const lamp = screen.getByRole('button', { name: /^YOU\s*2\s*waiting on you$/ })
  fireEvent.click(lamp)
  const drawer = await screen.findByRole('dialog', { name: 'Needs you' })
  expect(within(drawer).getByText('Iyo’s 2-line suggestion')).toBeTruthy()
  expect(within(drawer).getByText(/Iyo tried to edit/)).toBeTruthy()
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
  fireEvent.click(screen.getByRole('button', { name: 'Driver and advisor' }))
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
  expect(Number(document.documentElement.style.getPropertyValue('--scrim'))).toBeGreaterThan(0.5)
  expect(within(sheet).getByRole('button', { name: /Fit the theme/ })).toBeTruthy()
  fireEvent.click(within(sheet).getByRole('radio', { name: 'Solid' }))
  expect(document.documentElement.dataset.glass).toBeUndefined()
})
