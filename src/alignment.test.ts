import { expect, it } from 'vitest'

import { ALIGNMENT, IMPORTANT, LOCAL_ONLY } from './contract/alignment'
import { FACTORY_MODULES, OPERATIONS } from './contract/factory'

// The ADE and the factory stay aligned by test, not by memory. The map lives in src/contract/alignment.ts.

const sources = import.meta.glob<string>(['./**/*.{ts,tsx}', '!./**/*.test.*', '!./routeTree.gen.ts', '!./test/**'], {
  query: '?raw',
  import: 'default',
  eager: true,
})
const features = [...new Set(Object.keys(sources).flatMap((p) => /^\.\/features\/([^/]+)\//.exec(p)?.[1] ?? []))]

it('maps every feature to the factory, or says why it is local', () => {
  expect(features.length).toBeGreaterThan(5) // the glob found the features
  const mapped = new Set([...ALIGNMENT.map((a) => a.ade), ...Object.keys(LOCAL_ONLY)])
  expect(features.filter((f) => !mapped.has(f))).toEqual([])
  expect([...mapped].filter((m) => !features.includes(m))).toEqual([]) // and names no folder that's gone
})

it('gives every important factory module an ADE counterpart', () => {
  const covered = new Set(ALIGNMENT.flatMap((a) => a.factory))
  expect(IMPORTANT.filter((m) => !covered.has(m))).toEqual([])
  expect(ALIGNMENT.flatMap((a) => a.factory).filter((m) => !FACTORY_MODULES.includes(m))).toEqual([])
})

it('uses every operation in the contract, so none is orphaned', () => {
  const used = new Set(ALIGNMENT.flatMap((a) => a.uses))
  expect(Object.keys(OPERATIONS).filter((o) => !used.has(o as keyof typeof OPERATIONS))).toEqual([])
})

it('writes factory shapes only in the contract folder', () => {
  // A second copy of a shared shape is how the two sides drift apart.
  const shapes = /\binterface (WorkOrder|HandBackBundle|HandoverLine)\b|\btype (WorkOrder|HandBackBundle)\b/
  const elsewhere = Object.entries(sources)
    .filter(([path, text]) => !path.startsWith('./contract/') && shapes.test(text))
    .map(([path]) => path)
  expect(elsewhere).toEqual([])
})

// "Verified" means one thing: a factory receipt that passed its check. Outside "not verified", the word may appear
// only in these files, each with its reason.
const VERIFIED: Record<string, string> = {
  './components/presence.tsx': 'the verified state, shown only for a checked receipt',
  './components/brand/agent-character.tsx': 'a checked receipt reads as done',
  './features/handback/ticket.tsx': 'the receipt itself',
  './features/handback/proof.ts': 'checking a receipt',
  './features/handback/hand-back.tsx': 'says only the receipt makes work verified',
  './features/handback/preflight.ts': 'says pre-flight never means verified',
  './features/handback/demo-factory.ts': 'the demo factory, which signs',
  './features/editor/output-panes.tsx': 'says only the receipt makes it verified',
  './features/desk/status-bar.tsx': 'says verified only by a factory receipt',
  './features/agent/advisor.tsx': 'says the factory decides what is verified',
}

it('says "verified" only where a receipt is meant', () => {
  const bare = /(?<!not |un)\bverified\b/i
  const outside = Object.entries(sources)
    .filter(
      ([path, text]) => !(path in VERIFIED) && text.split('\n').some((l) => bare.test(l.replace(/not verified/gi, ''))),
    )
    .map(([path]) => path)
  expect(outside).toEqual([])
})
