/// <reference types="node" />
import { readFileSync } from 'node:fs'

import { expect, it } from 'vitest'

import { EXIT_MS } from './lib/motion'

// Read from disk: Vitest hands CSS imports back empty.
const css = readFileSync('src/styles/app.css', 'utf8') // tests run from the project folder

// Motion has one set of timings: the tokens in app.css (--motion-quick, --motion-move, --motion-exit and two
// curves). Components use them through Tailwind's defaults and the motion-enter / motion-exit utilities, never a
// number of their own. A few one-time moments keep their own pace on purpose; each is listed with its reason.
const MOMENTS: Record<string, string> = {
  './features/agent/agent-states.tsx': 'the restart icon turns at a slow, steady rate: progress, not a transition',
}

const sources = import.meta.glob<string>(['./**/*.{ts,tsx}', '!./**/*.test.*', '!./routeTree.gen.ts'], {
  query: '?raw',
  import: 'default',
  eager: true,
})

it('keeps raw timings out of components', () => {
  const raw = [
    /\bduration-(?:\d|\[)/, // a Tailwind duration of its own
    /\bease-(?:in|out|linear|\[)/, // a Tailwind curve of its own
    /\[animation-duration:/,
    /\d+m?s\s+(?:ease|linear|cubic-bezier)/, // a CSS timing in a style string
    /\banimate-pulse\b/, // nothing pulses
  ]
  const outside = Object.entries(sources)
    .filter(([path, text]) => raw.some((r) => r.test(text)) && !(path in MOMENTS))
    .map(([path]) => path)
  expect(outside).toEqual([])
  expect(Object.keys(sources).length).toBeGreaterThan(10) // the glob found the sources
})

it('times every CSS transition with the tokens', () => {
  const transitions = [...css.matchAll(/transition:([^;]*);/g)].map((m) => m[1])
  expect(transitions.length).toBeGreaterThan(1)
  // Signal's wallpaper crossfade on a theme change is its one slow moment.
  const own = transitions.filter((t) => !t.includes('var(--motion-') && !/\b2s ease\b/.test(t))
  expect(own).toEqual([])
})

it('waits exactly as long as the exit takes', () => {
  expect(css).toContain(`--motion-exit: ${EXIT_MS}ms;`)
})
