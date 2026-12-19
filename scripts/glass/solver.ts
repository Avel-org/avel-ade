// The glass solver: how solid each panel must be for its text to stay readable over a wallpaper. It runs once, ahead
// of time (scripts/glass/table.ts), not in the app.

export type RGB = [number, number, number]

export const hexToRgb = (hex: string): RGB => {
  const h = hex.trim().replace('#', '')
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)) as RGB
}

const lin = (v: number) => {
  const c = v / 255
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
}
const lum = ([r, g, b]: RGB) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b)
export const contrastRgb = (a: RGB, b: RGB) => {
  const x = lum(a)
  const y = lum(b)
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
}
/** A glass panel of colour `bg` at opacity `a` over a wallpaper pixel. */
export const over = (bg: RGB, px: RGB, a: number): RGB => [0, 1, 2].map((i) => bg[i] * a + px[i] * (1 - a)) as RGB
export const mixRgb = (x: RGB, y: RGB, t: number): RGB => [0, 1, 2].map((i) => x[i] + (y[i] - x[i]) * t) as RGB

/** CSS brightness() then contrast(), per channel in sRGB, as the page applies them to the wallpaper. */
export const tone = (px: RGB, b: number, c: number): RGB =>
  px.map((v) => {
    const bright = Math.min(1, (v / 255) * b) // each filter step is clamped to 0–1
    return Math.max(0, Math.min(1, (bright - 0.5) * c + 0.5)) * 255
  }) as RGB

interface Ink {
  color: RGB
  min: number
}

/** What the letters actually sit on: the glass at `a`, then the halo on top of it. */
export const withHalo = (a: number, halo: number) => 1 - (1 - a) * (1 - halo)

/** The samples that can decide readability: the brightest and darkest few percent, near-duplicates dropped. */
export function extremes(samples: RGB[], share = 0.03): RGB[] {
  if (samples.length <= 64) return samples
  const sorted = samples
    .map((px) => ({ px, l: lum(px) }))
    .sort((a, b) => a.l - b.l)
    .map((x) => x.px)
  const k = Math.max(8, Math.ceil(sorted.length * share))
  const seen = new Set<string>()
  return [...sorted.slice(0, k), ...sorted.slice(-k)].filter((px) => {
    const key = px.map((v) => Math.round(v / 4)).join(',')
    return seen.has(key) ? false : (seen.add(key), true)
  })
}

/** The lowest opacity from `base` up at which every ink reads at its minimum over every sample, halo included. */
export function solveAlpha(bg: RGB, inks: Ink[], samples: RGB[], base: number, halo: number, max: number) {
  const pts = extremes(samples)
  const worstAt = (a: number) => {
    const cover = withHalo(a, halo)
    let worst = Infinity
    for (const ink of inks)
      for (const px of pts) worst = Math.min(worst, contrastRgb(ink.color, over(bg, px, cover)) / ink.min)
    return worst
  }
  if (worstAt(base) >= 1) return { alpha: round(base), met: true }
  if (worstAt(max) < 1) return { alpha: max, met: false }
  // More glass only ever helps (the panel moves toward its own colour), so halve the gap to 0.005, then round up.
  let lo = base
  let hi = max
  while (hi - lo > 0.005) {
    const mid = (lo + hi) / 2
    if (worstAt(mid) >= 1) hi = mid
    else lo = mid
  }
  return { alpha: Math.min(max, Math.ceil(hi * 100) / 100), met: true }
}
export const round = (n: number) => Math.round(n * 100) / 100
