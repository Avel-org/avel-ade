import { expect, it } from 'vitest'

// Hairlines, after Warp: a line only where an edge does work (a dock against the code, above the composer, the
// editor/output split, a sheet's header and footer). No lines between rows, under tab strips or around footers: group
// with space or a faint tint instead. Lines are `border-line-row` (about 10 % of the text colour), never `border-border`.
// Each file may have this many one-sided lines, and no more; a new one needs a row here, with its reason.
const ALLOW: Record<string, [number, string]> = {
  './features/desk/desk.tsx': [2, 'each side dock’s edge against the code'],
  './features/desk/desk-skeleton.tsx': [2, 'the same edges while the desk loads'],
  './features/editor/editor.tsx': [1, 'the output panel’s top edge'],
  './features/agent/composer.tsx': [1, 'the line above the composer'],
  './features/desk/presence-dock.tsx': [1, 'between the floating presence’s waiting list and its controls'],
  './features/agent/agent-pane.tsx': [1, 'the bar beside a quoted step list'],
  './features/editor/changes-pane.tsx': [1, 'a diff’s file header'],
  './features/settings/settings.tsx': [1, 'settings.json’s file header'],
  './components/ui/sheet.tsx': [2, 'a sheet’s header and footer'],
  './components/ui/command.tsx': [1, 'the palette’s input above its results'],
  './components/ui/table.tsx': [1, 'a data table’s header row'],
  './components/ui/scroll-area.tsx': [2, 'the scrollbar’s transparent padding'],
}

const sources = import.meta.glob<string>(['./**/*.tsx', '!./**/*.test.*'], {
  query: '?raw',
  import: 'default',
  eager: true,
})
const ONE_SIDED = /\b(?:border-[tblrxy]|divide-[xy])\b/g

it('draws a line only where an edge does work', () => {
  const over = Object.entries(sources)
    .map(([path, text]) => ({ path, n: text.match(ONE_SIDED)?.length ?? 0, max: ALLOW[path]?.[0] ?? 0 }))
    .filter((f) => f.n > f.max)
    .map((f) => `${f.path}: ${f.n} (allowed ${f.max})`)
  expect(over).toEqual([])
  expect(Object.keys(sources).length).toBeGreaterThan(10) // the glob found the sources
})

it('draws one-sided lines in the row colour, never border-border', () => {
  const mixed = Object.entries(sources)
    .filter(([path]) => path.startsWith('./features/'))
    .filter(([, text]) => /\b(?:border-[tblrxy]|divide-[xy])\b[^"'`]*\b(?:border|divide)-border\b/.test(text))
    .map(([path]) => path)
  expect(mixed).toEqual([])
})
