import { describe, expect, it } from 'vitest'

import { contrast, derive, THEMES } from './themes'

describe('themes', () => {
  it.each(THEMES.filter((t) => !t.id.startsWith('avel-')))('$name keeps text readable', (t) => {
    const v = derive(t)
    expect(contrast(v['--foreground'], v['--background'])).toBeGreaterThanOrEqual(7)
    expect(contrast(v['--muted-foreground'], v['--background'])).toBeGreaterThanOrEqual(4.5)
    expect(contrast(v['--dim'], v['--background'])).toBeGreaterThanOrEqual(4.5)
  })

  it('never sets a signal colour', () => {
    for (const t of THEMES) for (const name of Object.keys(derive(t))) expect(name).not.toMatch(/needs|ok|destructive/)
  })
})
