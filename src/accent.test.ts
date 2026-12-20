import { expect, it } from 'vitest'

// AVEL's accent (`needs`) means "needs you" and nothing else. Only these files may use it, each for a reason.
const ALLOW: Record<string, string> = {
  './components/ui/button.tsx': 'the key that answers what needs you',
  './components/ui/badge.tsx': 'the needs-you tag',
  './components/instruments.tsx': 'a lamp in the needs-you state',
  './features/agent/agent-plan.tsx': 'the checkpoint and decision the agent is waiting on you for',
  './features/editor/output-panes.tsx': 'the BOUNDARY light while Iyo waits on your answer',
  './features/start/home.tsx': 'the list of what waits on you, across modules',
  './components/presence.tsx': 'the A and the LED ring when something waits on you',
  './features/desk/needs-drawer.tsx': 'the Needs you drawer and its Answer keys',
  './features/agent/dispatch.tsx': 'the team thread’s entry and lamp that wait on you',
  './features/agent/threads-list.tsx': 'the thread whose agent waits on you, in the workspace list',
  './features/desk/desk-chips.tsx': 'the chip in the top bar that says how many things need you',
}

const sources = import.meta.glob<string>(['./**/*.{ts,tsx}', '!./**/*.test.*', '!./routeTree.gen.ts'], {
  query: '?raw',
  import: 'default',
  eager: true,
})

it('uses the accent only where something needs you', () => {
  const uses = /\b(?:bg|text|ring|border|shadow|outline)-needs\b|variant="needs"/
  const outside = Object.entries(sources)
    .filter(([path, text]) => uses.test(text) && !(path in ALLOW))
    .map(([path]) => path)
  expect(outside).toEqual([])
  expect(Object.keys(sources).length).toBeGreaterThan(10) // the glob found the sources
})
