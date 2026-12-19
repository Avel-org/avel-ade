// Works out the glass for every wallpaper, theme and dim step, ahead of time, and writes src/features/glass/glass-table.json.
// Run it after changing a theme, a wallpaper or a glass constant: node scripts/glass/table.ts
//
// For each case it renders the wallpaper, applies each wallpaper tone (gentlest first) and the dimming layer, and
// finds how solid the clear frames and the frosted editor must be for their text to read: body text 7:1, secondary
// text 5:1, line numbers 4.5:1, counting the text halo. It samples the whole picture in 8 px blocks, the finest the
// blur ever gets, so the answer holds wherever a panel sits and at any blur.
import { writeFileSync } from 'node:fs'

import { Resvg } from '@resvg/resvg-js'

import { BASE, DIM_STEPS, FOCUS, HALO_COVER, MAX_ALPHA, TONES } from '../../src/features/glass/glass.ts'
import { hexToRgb, mixRgb, type RGB, round, solveAlpha, tone } from './solver.ts'
import { inputHash, themeInks, wallpaperIds, wallpaperSvg } from './inputs.ts'

const WIDTH = 1920
const BLOCK = 8

function blocks(svg: string): RGB[] {
  const png = new Resvg(svg, { fitTo: { mode: 'width', value: WIDTH } }).render()
  const { width, height, pixels } = png
  const out: RGB[] = []
  for (let by = 0; by + BLOCK <= height; by += BLOCK)
    for (let bx = 0; bx + BLOCK <= width; bx += BLOCK) {
      let r = 0
      let g = 0
      let b = 0
      for (let y = by; y < by + BLOCK; y++)
        for (let x = bx; x < bx + BLOCK; x++) {
          const i = (y * width + x) * 4
          r += pixels[i]
          g += pixels[i + 1]
          b += pixels[i + 2]
        }
      const n = BLOCK * BLOCK
      out.push([r / n, g / n, b / n])
    }
  // Many blocks share a colour; one of each is enough (to within 1/255).
  const seen = new Map<string, RGB>()
  for (const px of out) seen.set(px.map(Math.round).join(','), px)
  return [...seen.values()]
}

const table: Record<
  string,
  Record<string, Record<string, { tone: number; clear: number; frost: number; met: boolean }>>
> = {}
const themes = themeInks()
for (const id of wallpaperIds()) {
  table[id] = {}
  const art = { dark: blocks(wallpaperSvg(id, true)), light: blocks(wallpaperSvg(id, false)) }
  for (const t of themes) {
    table[id][t.id] = {}
    const tones = TONES[t.dark ? 'dark' : 'light']
    const bg = hexToRgb(t.background)
    const scrim: RGB = t.dark ? [0, 0, 0] : [255, 255, 255]
    const ui = [
      { color: hexToRgb(t.foreground), min: 7 },
      { color: hexToRgb(t.muted), min: 5 },
    ]
    const code = [...ui, { color: hexToRgb(t.dim), min: 4.5 }]
    for (const dim of DIM_STEPS) {
      const tries = tones.map((tn) => {
        const px = art[t.dark ? 'dark' : 'light'].map((p) => mixRgb(tone(p, tn.b, tn.c), scrim, dim / 100))
        const clear = solveAlpha(bg, ui, px, BASE.clear, HALO_COVER.ui, MAX_ALPHA)
        // The editor holds code and interface text, so it counts on the thinner of the two halos.
        const frost = solveAlpha(bg, code, px, BASE.frost, Math.min(HALO_COVER.ui, HALO_COVER.code), MAX_ALPHA)
        return { clear, frost, extra: clear.alpha - BASE.clear + frost.alpha - BASE.frost }
      })
      // The gentlest tone whose extra opacity is within 0.05 of the best: the art is softened only when it buys clearer glass.
      const best = Math.min(...tries.map((x) => x.extra))
      const chosen = tries.findIndex((x) => x.extra <= best + 0.05)
      const { clear, frost } = tries[chosen]
      table[id][t.id][dim] = {
        tone: chosen,
        clear: round(clear.alpha),
        frost: round(frost.alpha),
        met: clear.met && frost.met,
      }
    }
  }
}

const out = { inputHash: inputHash(), focus: FOCUS, table }
writeFileSync(new URL('../../src/features/glass/glass-table.json', import.meta.url), JSON.stringify(out) + '\n')
console.log(
  `glass-table.json: ${wallpaperIds().length} wallpapers × ${themes.length} themes × ${DIM_STEPS.length} dim steps`,
)
