import { describe, expect, it } from 'vitest'

import { BASE, DIM_STEPS, GLASS_DEFAULT, HALO_LAYERS, haloCss, MAX_ALPHA, WALLPAPERS } from './glass'
import { THEMES } from '@/features/themes/themes'
import { glassFor } from './use-glass'

describe('the glass table', () => {
  it('has an answer for every wallpaper, theme and dim step, within the allowed opacities', () => {
    for (const { id: w } of WALLPAPERS.filter((x) => x.id !== 'system'))
      for (const t of THEMES)
        for (const dim of DIM_STEPS) {
          const look = glassFor({ ...GLASS_DEFAULT, on: true, wallpaper: w, dim }, t.id)
          expect(look.alpha.clear).toBeGreaterThanOrEqual(BASE.clear)
          expect(look.alpha.frost).toBeGreaterThanOrEqual(BASE.frost)
          expect(Math.max(look.alpha.clear, look.alpha.frost, look.focus.frost)).toBeLessThanOrEqual(MAX_ALPHA)
        }
  })

  // Pinned so a change to the solver or the theme shows up here. On #14181D it was 0.61 (measured on screen); the deeper
  // #0F1216 needs less glass for the same contrast. Re-measure on screen whenever AVEL dark's background changes.
  it('keeps the solved answer for AVEL dark (#0F1216) over Dusk Shrine: editor 0.58, toned 4 steps', () => {
    const look = glassFor({ ...GLASS_DEFAULT, on: true }, 'avel-dark')
    expect(look.alpha.frost).toBe(0.58)
    expect(look.tone).toBe(4)
    expect(look.met).toBe(true)
  })

  it('says which dim restores full contrast when this one can’t', () => {
    const look = glassFor({ ...GLASS_DEFAULT, on: true, dim: 0 }, 'paper')
    expect(look.met).toBe(false)
    expect(look.minDim).toBeGreaterThan(0)
  })

  it('keeps the halo in one place: the stylesheet gets exactly these layers, code lighter than interface text', () => {
    expect(haloCss(HALO_LAYERS.code)).toBe('0 0 1px var(--halo), 0 0 6px var(--halo)')
    expect(HALO_LAYERS.code.length).toBeLessThan(HALO_LAYERS.ui.length)
  })
})
