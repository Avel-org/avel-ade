/// <reference types="node" />
import { readFileSync } from 'node:fs'

import { describe, expect, it } from 'vitest'

import { GLASS_DEFAULT, LIFT, MAX_SCRIM, STRENGTH_STEPS, TONES, WALLPAPERS } from './glass'
import { OWN_INKS, TEXT_COLOURS, THEMES, inksFor } from '@/features/themes/themes'
import { contrastRgb, hexToRgb, mixHex, type RGB } from './contrast'
import { liftedInks, liftedVars } from './inks'
import { fitTheme, lookFor, needFor, readGlass } from './use-glass'

const theme = (id: string) => THEMES.find((t) => t.id === id)!
const css = readFileSync('src/styles/app.css', 'utf8')
/** The declarations of one top-level block of app.css, by its selector. */
const block = (selector: string) => {
  const at = css.indexOf(`\n${selector} {`)
  if (at < 0) throw new Error(`app.css has no ${selector} block`)
  return css.slice(at, css.indexOf('\n}', at))
}
const value = (text: string, n: string) =>
  text.match(new RegExp(`\\n\\s*${n}:\\s*(#[0-9a-fA-F]{6});`))?.[1]?.toUpperCase()

describe('the backdrop table', () => {
  it('has an answer for every image and theme, within the allowed overlay and tones', () => {
    for (const { id: w } of WALLPAPERS.filter((x) => x.id !== 'system'))
      for (const t of THEMES) {
        const need = needFor(w, t, null)!
        expect(need.scrim).toBeGreaterThanOrEqual(0)
        expect(need.scrim).toBeLessThanOrEqual(MAX_SCRIM)
        expect(need.tone).toBeGreaterThanOrEqual(0)
        expect(need.tone).toBeLessThan(TONES[t.base].length)
      }
  })

  // Pinned so a change to the solver, the theme or the image shows up here.
  it('keeps the solved answer for AVEL dark over Dusk Shrine: overlay 0.37 on a toned image, with the quieter colours lifted', () => {
    expect(needFor('dusk-shrine', theme('avel-dark'), null)).toEqual({ tone: 4, scrim: 0.37, met: true })
  })

  it('caps the strength where the text needs it', () => {
    const look = lookFor({ ...GLASS_DEFAULT, on: true, strength: 60 }, { tone: 0, scrim: 0.71, met: true })
    expect(look.maxStrength).toBe(25)
    expect(look.scrim).toBe(0.75)
    // a weaker strength only adds overlay
    expect(lookFor({ ...GLASS_DEFAULT, strength: 10 }, { tone: 0, scrim: 0.71, met: true }).scrim).toBe(0.9)
  })

  it('moves an old glass setting to the backdrop’s', () => {
    const old = JSON.stringify({ on: true, wallpaper: 'neon-rain', dim: 20, blur: 14, frost: true })
    expect(readGlass(old)).toEqual({ on: true, wallpaper: 'neon-rain', strength: GLASS_DEFAULT.strength })
    expect(readGlass(JSON.stringify({ strength: 33 })).strength).toBe(GLASS_DEFAULT.strength)
    expect(readGlass('not json')).toEqual(GLASS_DEFAULT)
    expect(STRENGTH_STEPS).toContain(GLASS_DEFAULT.strength)
  })

  it('fits a theme whose text reads, and never picks High contrast', () => {
    for (const { id: w } of WALLPAPERS.filter((x) => x.id !== 'system')) {
      const t = fitTheme(w, null, theme('avel-dark'))!
      expect(t.id).not.toBe('contrast')
      expect(needFor(w, t, null)!.met).toBe(true)
    }
  })

  it('solves your own image on this device', () => {
    const dark: RGB[] = Array.from({ length: 200 }, (_, i) => [10 + (i % 20), 12 + (i % 15), 20 + (i % 25)])
    const need = needFor('own', theme('avel-dark'), dark)!
    expect(need.met).toBe(true)
    expect(need.scrim).toBeLessThan(0.3)
    expect(needFor('own', theme('avel-dark'), null)).toBeNull() // still measuring
    expect(lookFor(GLASS_DEFAULT, null).measuring).toBe(true)
    expect(fitTheme('own', dark, theme('avel-dark'))!.base).toBe('dark')
  })

  it('lifts only the quieter colours over an image, toward the text colour, so each reads better than before', () => {
    for (const t of THEMES) {
      const own = inksFor(t)
      const lifted = liftedInks(t)
      expect(lifted.foreground).toBe(own.foreground)
      expect(lifted.muted).toBe(mixHex(own.foreground, own.background, LIFT.muted))
      const bg = hexToRgb(own.background)
      const gain = (a: string, b: string) => contrastRgb(hexToRgb(a), bg) - contrastRgb(hexToRgb(b), bg)
      expect(gain(lifted.dim, own.dim)).toBeGreaterThanOrEqual(-0.01)
      lifted.extra!.forEach((c, i) => expect(gain(c, own.extra![i])).toBeGreaterThanOrEqual(0)) // toward white or black
      // every lifted colour has a variable to land in, and nothing else is touched
      const vars = liftedVars(t)
      expect(vars.length).toBe(2 + own.extra!.length)
      expect(
        vars.every(([n]) =>
          /^--(muted-foreground|dim|needs-foreground|ok-foreground|destructive-foreground|syn-\w+)$/.test(n),
        ),
      ).toBe(true)
    }
  })
})

describe('the colours the backdrop is solved for', () => {
  it('match AVEL’s own in app.css', () => {
    for (const [id, sel] of [
      ['avel-light', ':root'],
      ['avel-dark', '.dark'],
    ] as const) {
      const b = block(sel)
      expect(OWN_INKS[id]).toEqual({
        background: value(b, '--background'),
        foreground: value(b, '--foreground'),
        muted: value(b, '--muted-foreground'),
        dim: value(b, '--dim'),
      })
    }
  })

  it('match the signal and code colours in app.css', () => {
    const signals = (b: string, base: string) =>
      ['--needs-foreground', '--ok-foreground', '--destructive-foreground'].map((n) => value(b, n) ?? value(base, n))
    const light = block(':root')
    const dark = block('.dark')
    expect(TEXT_COLOURS.signals.light).toEqual(signals(light, light))
    expect(TEXT_COLOURS.signals.dark).toEqual(signals(dark, dark))
    expect(TEXT_COLOURS.signals['signal-dark']).toEqual(signals(block("html[data-theme='signal-dark']"), dark))
    expect(TEXT_COLOURS.signals['signal-light']).toEqual(signals(block("html[data-theme='signal-light']"), light))

    const SYN = ['keyword', 'type', 'ident', 'punct', 'string', 'number', 'regexp'].map((n) => `--syn-${n}`)
    const syntax = (b: string) => SYN.map((n) => value(b, n))
    expect(TEXT_COLOURS.syntax.light).toEqual(syntax(block('html:not(.dark)')))
    expect(TEXT_COLOURS.syntax['signal-dark']).toEqual(syntax(block("html[data-theme='signal-dark']")))
    expect(TEXT_COLOURS.syntax['signal-light']).toEqual(syntax(block("html[data-theme='signal-light']")))
    // other dark themes set only the keyword and regexp colours; the middle one is Monaco's own string colour
    const darkSyn = block("html.dark:not([data-theme^='signal-'])")
    expect([TEXT_COLOURS.syntax.dark[0], TEXT_COLOURS.syntax.dark[2]]).toEqual([
      value(darkSyn, '--syn-keyword'),
      value(darkSyn, '--syn-regexp'),
    ])
  })
})
