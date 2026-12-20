// The backdrop solver: how strong the overlay of the theme's background must be, over an image, for every text colour
// to read. Used ahead of time for the built-in images (scripts/glass/table.ts) and in the app for your own image
// (use-glass.ts). It imports nothing, so both sides can share it.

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

/** WCAG 2 contrast ratio. */
export const contrastRgb = (a: RGB, b: RGB) => {
  const x = lum(a)
  const y = lum(b)
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
}
/** `a` mixed with `b`, `t` of the way from b to a (t = 1 is all a), as a #rrggbb colour. */
export const mixHex = (a: string, b: string, t: number) => {
  const [x, y] = [hexToRgb(a), hexToRgb(b)]
  return `#${x
    .map((v, i) =>
      Math.round(v * t + y[i] * (1 - t))
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`.toUpperCase()
}

/** Colour `top` at opacity `a` over a pixel. */
export const over = (top: RGB, px: RGB, a: number): RGB => [0, 1, 2].map((i) => top[i] * a + px[i] * (1 - a)) as RGB

/** CSS brightness() then contrast(), per channel in sRGB, as the page applies them to the image. */
export const tone = (px: RGB, b: number, c: number): RGB =>
  px.map((v) => {
    const bright = Math.min(1, Math.max(0, (v / 255) * b)) // each filter step is clamped to 0–1
    return Math.max(0, Math.min(1, (bright - 0.5) * c + 0.5)) * 255
  }) as RGB

/** A text colour and the contrast it must keep. */
export interface Ink {
  color: RGB
  min: number
}

/** The samples that can decide readability: the darkest and brightest few percent, near-duplicates dropped. */
function extremes(samples: RGB[], share = 0.03): RGB[] {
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

/**
 * What each ink must reach over the image. An ink already under 4.5:1 on the solid theme is held to its solid level;
 * the rest get a 0.1 margin, for the measuring copy smoothing out bright specks.
 */
function goal(bg: RGB, ink: Ink) {
  const solid = contrastRgb(ink.color, bg)
  return solid < 4.5 ? solid - 0.1 : Math.min(ink.min + 0.1, Math.max(4.5, solid - 0.1))
}

/** The weakest overlay of `bg` at which every ink reaches its goal over every sample. */
export function solveScrim(bg: RGB, inks: Ink[], samples: RGB[], max: number) {
  const pts = extremes(samples)
  const goals = inks.map((ink) => goal(bg, ink))
  const holds = (a: number) =>
    pts.every((px) => {
      const under = over(bg, px, a)
      return inks.every((ink, i) => contrastRgb(ink.color, under) >= goals[i])
    })
  if (holds(0)) return { scrim: 0, met: true }
  if (!holds(max)) return { scrim: max, met: false }
  // More overlay only ever helps (the backdrop moves toward the theme's own colour), so halve the gap to 0.005.
  let lo = 0
  let hi = max
  while (hi - lo > 0.005) {
    const mid = (lo + hi) / 2
    if (holds(mid)) hi = mid
    else lo = mid
  }
  return { scrim: Math.min(max, Math.ceil(hi * 100) / 100), met: true }
}

/** The gentlest tone of the image whose overlay is within 0.05 of the best: the art is toned only when it pays. */
export function solveBackdrop(bg: RGB, inks: Ink[], samples: RGB[], tones: { b: number; c: number }[], max: number) {
  const tries = tones.map((t) =>
    solveScrim(
      bg,
      inks,
      samples.map((px) => tone(px, t.b, t.c)),
      max,
    ),
  )
  const best = Math.min(...tries.map((x) => x.scrim))
  const chosen = tries.findIndex((x) => x.scrim <= best + 0.05)
  return { tone: chosen, scrim: tries[chosen].scrim, met: tries[chosen].met }
}

/** The average colour of each `block` × `block` square of an RGBA image, duplicates dropped. */
export function blockSamples(rgba: ArrayLike<number>, w: number, h: number, block: number): RGB[] {
  const seen = new Map<string, RGB>()
  for (let by = 0; by + block <= h; by += block)
    for (let bx = 0; bx + block <= w; bx += block) {
      let r = 0
      let g = 0
      let b = 0
      for (let y = by; y < by + block; y++)
        for (let x = bx; x < bx + block; x++) {
          const i = (y * w + x) * 4
          r += rgba[i]
          g += rgba[i + 1]
          b += rgba[i + 2]
        }
      const n = block * block
      const px: RGB = [r / n, g / n, b / n]
      seen.set(px.map(Math.round).join(','), px)
    }
  return [...seen.values()]
}

/** A theme's text colours, as the solver needs them. */
export interface InkList {
  background: string
  foreground: string
  muted: string
  dim: string
  extra?: readonly string[]
}

/** Body text at 7:1; secondary text, line numbers and every other text colour at 4.5:1. */
export const inksOf = (t: InkList): Ink[] => [
  { color: hexToRgb(t.foreground), min: 7 },
  ...[t.muted, t.dim, ...(t.extra ?? [])].map((c) => ({ color: hexToRgb(c), min: 4.5 })),
]

/** The average colour of the samples. */
export function meanOf(samples: RGB[]): RGB {
  if (!samples.length) return [0, 0, 0]
  const sum = samples.reduce((s, px) => [s[0] + px[0], s[1] + px[1], s[2] + px[2]] as RGB, [0, 0, 0] as RGB)
  return sum.map((v) => v / samples.length) as RGB
}
