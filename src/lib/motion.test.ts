import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { EXIT_MS, readMotion, setMotion, useEnterExit } from './motion'

beforeEach(() => localStorage.clear())
afterEach(() => {
  vi.useRealTimers()
  delete document.documentElement.dataset.motion
})

it('starts Live, and remembers and applies a choice', () => {
  expect(readMotion()).toBe('live')
  const root = document.createElement('html')
  setMotion('subtle', root)
  expect(root.dataset.motion).toBe('subtle')
  expect(readMotion()).toBe('subtle')
})

it('ignores a stored value it does not know', () => {
  localStorage.setItem('avel.ade.motion', 'wild')
  expect(readMotion()).toBe('live')
})

it('keeps a closing part on screen until its exit is over', () => {
  vi.useFakeTimers()
  const { result, rerender } = renderHook(({ open }) => useEnterExit(open), { initialProps: { open: true } })
  expect(result.current).toEqual({ shown: true, phase: 'rest' }) // already open on first render: no entrance
  rerender({ open: false })
  expect(result.current).toEqual({ shown: true, phase: 'exit' })
  act(() => vi.advanceTimersByTime(EXIT_MS))
  expect(result.current).toEqual({ shown: false, phase: 'rest' })
  rerender({ open: true })
  expect(result.current).toEqual({ shown: true, phase: 'enter' })
})

it('enters again if reopened while leaving', () => {
  vi.useFakeTimers()
  const { result, rerender } = renderHook(({ open }) => useEnterExit(open), { initialProps: { open: true } })
  rerender({ open: false })
  rerender({ open: true })
  act(() => vi.advanceTimersByTime(EXIT_MS))
  expect(result.current).toEqual({ shown: true, phase: 'enter' })
})

it('closes at once under Still', () => {
  document.documentElement.dataset.motion = 'still'
  const { result, rerender } = renderHook(({ open }) => useEnterExit(open), { initialProps: { open: true } })
  rerender({ open: false })
  expect(result.current.shown).toBe(false)
})
