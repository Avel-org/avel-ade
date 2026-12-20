import { describe, expect, it } from 'vitest'

import { MAX_SCRIM, TONES } from '../../src/features/glass/glass.ts'
import { contrastRgb, hexToRgb, inksOf, over, type RGB, solveBackdrop, solveScrim } from './solver.ts'

const bg = hexToRgb('#0F1216') // AVEL dark
const body = { color: hexToRgb('#E6E8EA'), min: 7 }
const muted = { color: hexToRgb('#A3A9B0'), min: 4.5 }

describe('the backdrop overlay', () => {
  it('needs no overlay over an image already as dark as the theme', () => {
    const calm: RGB[] = [[15, 18, 22]]
    expect(solveScrim(bg, [body, muted], calm, MAX_SCRIM)).toEqual({ scrim: 0, met: true })
  })

  it('rises over a bright patch only until every ink reads', () => {
    const bright: RGB[] = [[246, 188, 107]] // the sunset in Dusk Shrine
    const { scrim, met } = solveScrim(bg, [body, muted], bright, MAX_SCRIM)
    expect(met).toBe(true)
    const under = over(bg, bright[0], scrim)
    expect(contrastRgb(body.color, under)).toBeGreaterThanOrEqual(7)
    expect(contrastRgb(muted.color, under)).toBeGreaterThanOrEqual(4.5)
    // the tightest ink sits just above its goal (min + 0.1); the search stops within 0.005 and rounds up to 0.01,
    // so two steps less and it wouldn't
    const tight = Math.min(contrastRgb(body.color, under) / 7.1, contrastRgb(muted.color, under) / 4.6)
    expect(tight).toBeGreaterThanOrEqual(1)
    expect(tight).toBeLessThan(1.05)
    const less = over(bg, bright[0], scrim - 0.02)
    expect(Math.min(contrastRgb(body.color, less) / 7.1, contrastRgb(muted.color, less) / 4.6)).toBeLessThan(1)
  })

  it('says so when a theme can’t get there', () => {
    // a grey at 4.56:1 on the solid theme falls to 4.28:1 over white even at the strongest overlay
    const grey = { color: [125, 125, 125] as RGB, min: 4.5 }
    expect(solveScrim(bg, [grey, body], [[255, 255, 255]], MAX_SCRIM)).toEqual({
      scrim: MAX_SCRIM,
      met: false,
    })
  })

  it('tones the image when that lowers the overlay', () => {
    const bright: RGB[] = [
      [246, 188, 107],
      [255, 255, 255],
      [20, 24, 29],
    ]
    const untoned = solveScrim(bg, [body, muted], bright, MAX_SCRIM)
    const toned = solveBackdrop(bg, [body, muted], bright, TONES.dark, MAX_SCRIM)
    expect(toned.tone).toBeGreaterThan(0)
    expect(toned.scrim).toBeLessThan(untoned.scrim)
  })

  it('asks body text for 7:1 and every other text colour for 4.5:1', () => {
    const inks = inksOf({
      background: '#0F1216',
      foreground: '#E6E8EA',
      muted: '#A3A9B0',
      dim: '#8F949A',
      extra: ['#FFB547'],
    })
    expect(inks.map((i) => i.min)).toEqual([7, 4.5, 4.5, 4.5])
  })
})
