// Works out the backdrop for every built-in image and theme, ahead of time, and writes
// src/features/glass/glass-table.json. Run it after changing a theme, an image, a text or code colour, or a backdrop
// constant: npm run glass
//
// For each case it renders the image (night art for dark themes, day art for light ones) at 1920 px wide, averages it
// in 8 px blocks, and finds the gentlest tone and the weakest overlay of the theme's background at which body text
// keeps 7:1 and every other text colour 4.5:1, anywhere on the image (src/features/glass/contrast.ts).
import { writeFileSync } from 'node:fs'

import { Resvg } from '@resvg/resvg-js'

import { MAX_SCRIM, TONES } from '../../src/features/glass/glass.ts'
import { blockSamples, hexToRgb, inksOf, type RGB, solveBackdrop } from './solver.ts'
import { inputHash, themeInks, wallpaperIds, wallpaperSvg } from './inputs.ts'

const WIDTH = 1920
const BLOCK = 8

function samples(svg: string): RGB[] {
  const { width, height, pixels } = new Resvg(svg, { fitTo: { mode: 'width', value: WIDTH } }).render()
  return blockSamples(pixels, width, height, BLOCK)
}

const table: Record<string, Record<string, { tone: number; scrim: number; met: boolean }>> = {}
const themes = themeInks()
for (const id of wallpaperIds()) {
  table[id] = {}
  const art = { dark: samples(wallpaperSvg(id, true)), light: samples(wallpaperSvg(id, false)) }
  for (const t of themes) {
    const base = t.dark ? 'dark' : 'light'
    table[id][t.id] = solveBackdrop(hexToRgb(t.background), inksOf(t), art[base], TONES[base], MAX_SCRIM)
  }
}

writeFileSync(
  new URL('../../src/features/glass/glass-table.json', import.meta.url),
  JSON.stringify({ inputHash: inputHash(), table }) + '\n',
)
console.log(`glass-table.json: ${wallpaperIds().length} images × ${themes.length} themes`)
for (const id of wallpaperIds())
  console.log(
    id.padEnd(13),
    Object.entries(table[id])
      .map(([t, r]) => `${t} ${r.tone}/${r.scrim}${r.met ? '' : '!'}`)
      .join('  '),
  )
