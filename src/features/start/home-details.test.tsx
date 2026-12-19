import { act, screen, within } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'

import { renderApp } from '@/test/render'

// The Missions page's instruments: the at-a-glance readouts, the lease counting down, and the window's title.

beforeEach(() => {
  localStorage.clear()
  localStorage.setItem('avel.ade.device', 'signed-in')
})

it('shows the readouts and puts what waits on you in the window title', async () => {
  await renderApp('/')
  const glance = await screen.findByLabelText('At a glance')
  expect(within(glance).getByText('WAITING')).toBeTruthy()
  expect(within(glance).getByText('2/5')).toBeTruthy()
  expect(document.title).toBe('● 1 waiting · Missions — AVEL')
})

it('counts the lease down each second', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  try {
    await renderApp('/')
    expect(await screen.findByText('41:00')).toBeTruthy()
    await act(async () => {
      vi.advanceTimersByTime(2000)
    })
    expect(screen.getByText('40:58')).toBeTruthy()
  } finally {
    vi.useRealTimers()
  }
})
