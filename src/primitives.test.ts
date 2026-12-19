import { expect, it } from 'vitest'

// Features are built from the primitives in components/ui: Button, Input, Textarea, Select, Choice, RowButton,
// Field, Well, Meter, Table, Alert and EmptyState. A raw control re-types focus rings, heights and colours that the
// primitives already get right, and drifts. A few controls are their own kind of thing; each is listed with why.
const OWN_KIND: Record<string, string> = {
  './features/editor/suggestion.tsx': 'the Rocker is one switch with two labelled sides (role=switch), not a button',
  './features/editor/output-panes.tsx':
    'the warning lights are panel lamps, and the terminal prompt is bare monospace on the terminal surface',
  './features/agent/agent-keypad.tsx': 'the dashed "set up…" key matches the keypad keys beside it',
  './features/settings/character-builder.tsx': 'the avatar is its own trigger: a round face, no key around it',
}

const sources = import.meta.glob<string>(['./**/*.tsx', '!./**/*.test.*', '!./components/ui/**', '!./test/**'], {
  query: '?raw',
  import: 'default',
  eager: true,
})

it('builds features from the primitives', () => {
  const raw = /<(?:button|input|textarea|table)\b/
  const outside = Object.entries(sources)
    .filter(([path, text]) => raw.test(text) && !(path in OWN_KIND))
    .map(([path]) => path)
  expect(outside).toEqual([])
  expect(Object.keys(sources).length).toBeGreaterThan(10) // the glob found the sources
})

it('keeps each allowance in use', () => {
  // an entry whose file no longer needs it goes, so the list stays honest
  const stale = Object.keys(OWN_KIND).filter((path) => !/<(?:button|input|textarea|table)\b/.test(sources[path] ?? ''))
  expect(stale).toEqual([])
})

it('sizes text from the type scale', () => {
  // label 11 (uppercase mono only), xs 12, ui 13, sm 14 and up: no sizes typed by hand, in classes or style props.
  // (Monaco's own fontSize option is the editor's setting, not a style: it isn't caught.)
  const typed = /\btext-\[\d|style=\{\{[^}]*\bfontSize\b/
  const all = import.meta.glob<string>(['./**/*.{ts,tsx}', '!./**/*.test.*'], {
    query: '?raw',
    import: 'default',
    eager: true,
  })
  const outside = Object.entries(all)
    .filter(([, text]) => typed.test(text))
    .map(([path]) => path)
  expect(outside).toEqual([])
})
