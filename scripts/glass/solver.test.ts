import { describe, expect, it } from 'vitest'

import { BASE, MAX_ALPHA } from '../../src/features/glass/glass.ts'
import { contrastRgb, extremes, hexToRgb, over, type RGB, solveAlpha, tone, withHalo } from './solver.ts'

const bg = hexToRgb('#14181D') // AVEL dark
const ink = { color: hexToRgb('#E9EBEC'), min: 7 }
const muted = { color: hexToRgb('#A7ADB3'), min: 4.5 }
const HALO = 0.21

describe('glass opacity', () => {
  it('keeps the base when the wallpaper behind is already calm', () => {
    const calm: RGB[] = [[20, 24, 29]]
    expect(solveAlpha(bg, [ink, muted], calm, BASE.clear, HALO, MAX_ALPHA)).toEqual({ alpha: BASE.clear, met: true })
  })

  it('rises over a bright patch until the text reads', () => {
    const bright: RGB[] = [[246, 188, 107]] // the sunset in Dusk Shrine
    const { alpha, met } = solveAlpha(bg, [ink, muted], bright, BASE.clear, HALO, MAX_ALPHA)
    expect(met).toBe(true)
    expect(alpha).toBeGreaterThan(BASE.clear)
    expect(contrastRgb(muted.color, over(bg, bright[0], withHalo(alpha, HALO)))).toBeGreaterThanOrEqual(4.5)
    expect(contrastRgb(ink.color, over(bg, bright[0], withHalo(alpha, HALO)))).toBeGreaterThanOrEqual(7)
  })

  it('counts the text halo: the same wallpaper needs less glass with it than without', () => {
    const bright: RGB[] = [[246, 188, 107]]
    expect(solveAlpha(bg, [ink, muted], bright, 0, HALO, MAX_ALPHA).alpha).toBeLessThan(
      solveAlpha(bg, [ink, muted], bright, 0, 0, MAX_ALPHA).alpha,
    )
  })

  it('never goes past the most solid glass it allows', () => {
    const white: RGB[] = [[255, 255, 255]]
    expect(solveAlpha(bg, [{ color: bg, min: 21 }], white, BASE.frost, HALO, MAX_ALPHA).alpha).toBe(MAX_ALPHA)
  })

  it('gives the same answer from the extremes as from the worst sample', () => {
    const many: RGB[] = Array.from({ length: 5000 }, (_, i) => [(i * 37) % 256, (i * 91) % 256, (i * 53) % 256])
    expect(extremes(many).length).toBeLessThan(400)
    const all = solveAlpha(bg, [ink, muted], many, BASE.clear, HALO, MAX_ALPHA)
    const worstOnly = solveAlpha(bg, [ink, muted], [[255, 255, 255]], BASE.clear, HALO, MAX_ALPHA)
    expect(all.alpha).toBeLessThanOrEqual(worstOnly.alpha)
  })

  it('tones the wallpaper the way CSS brightness() then contrast() does, clamped at each step', () => {
    expect(tone([255, 128, 0], 1, 1)).toEqual([255, 128, 0])
    expect(tone([255, 255, 255], 1.24, 1)).toEqual([255, 255, 255])
    expect(tone([255, 255, 255], 0.5, 0.7).map(Math.round)).toEqual([128, 128, 128])
  })
})
