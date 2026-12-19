// Builds the glass wallpapers from the original art in art/*.svg:
//   public/wallpapers/<name>.svg      night, for dark themes: highlights pulled down so text over glass stays easy to
//                                     read without dulling the whole picture (colours a little richer to make up)
//   public/wallpapers/<name>-day.svg  daylight, for light themes: every colour lifted into a pale, soft range
// Every colour keeps its hue, so the picture stays the same picture. Run: node scripts/wallpapers.mjs
import { readFileSync, writeFileSync } from 'node:fs'

const NAMES = ['dusk-shrine', 'neon-rain', 'blueprint', 'signal-lines']

const toHsl = (r, g, b) => {
  r /= 255
  g /= 255
  b /= 255
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const l = (max + min) / 2
  if (max === min) return [0, 0, l]
  const d = max - min
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
  const h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4
  return [h / 6, s, l]
}
const toRgb = (h, s, l) => {
  if (s === 0) return [l, l, l].map((v) => Math.round(v * 255))
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s
  const p = 2 * l - q
  const f = (t) => {
    t = (t + 1) % 1
    if (t < 1 / 6) return p + (q - p) * 6 * t
    if (t < 1 / 2) return q
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6
    return p
  }
  return [f(h + 1 / 3), f(h), f(h - 1 / 3)].map((v) => Math.round(v * 255))
}
const remap = (fn) => (hex) => {
  const n = parseInt(hex.slice(1), 16)
  const [r, g, b] = toRgb(...fn(...toHsl((n >> 16) & 255, (n >> 8) & 255, n & 255)))
  return (
    '#' +
    [r, g, b]
      .map((v) => v.toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase()
  )
}

// Night: anything brighter than 40 % lightness is compressed to under half its distance; saturation +15 %.
const night = remap((h, s, l) => [h, Math.min(1, s * 1.15), l <= 0.4 ? l : 0.4 + (l - 0.4) * 0.45])
// Day: lightness 0..1 → 0.66..0.97, saturation softened.
const day = remap((h, s, l) => [h, Math.min(1, s * 0.7), 0.66 + 0.31 * l])

for (const name of NAMES) {
  const src = readFileSync(`art/${name}.svg`, 'utf8')
  writeFileSync(`public/wallpapers/${name}.svg`, src.replace(/#[0-9A-Fa-f]{6}\b/g, night))
  writeFileSync(`public/wallpapers/${name}-day.svg`, src.replace(/#[0-9A-Fa-f]{6}\b/g, day))
  console.log(name)
}
