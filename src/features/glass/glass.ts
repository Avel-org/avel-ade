// Glass: transparent panels over the wallpaper, built so text stays easy to read whatever the wallpaper does.
//
// Panels rest nearly clear ("clear" frames 20 %, the "frost" editor 40 %). Text is kept readable by three things, in
// this order, and the glass only gets more solid if they aren't enough:
//   1. a text halo: a soft glow in the background colour behind every letter,
//   2. toning the wallpaper: its highlights softened (a brightness/contrast step, the gentlest that works),
//   3. raising the panels' opacity.
// Targets: body text 7:1, secondary text 5:1, line numbers 4.5:1. The answers are worked out ahead of time for every
// wallpaper, theme and dim step by scripts/glass/table.ts, into glass-table.json; the app looks them up (use-glass.ts).
// This file holds only the constants both sides share, so it imports nothing.

export type Wallpaper = 'dusk-shrine' | 'neon-rain' | 'blueprint' | 'signal-lines' | 'system'

export interface GlassSettings {
  on: boolean
  wallpaper: Wallpaper
  /** How much the wallpaper is dimmed (dark themes) or washed (light themes), 0–60 % in steps of 5. */
  dim: number
  /** Blur behind the clear panels, 0–40 px (the editor gets 1.5×). Lower shows more of the picture. */
  blur: number
  /** Frost: every panel takes the editor's frosted glass, more solid than clear. Only ever more readable. */
  frost?: boolean
}

export const WALLPAPERS: { id: Wallpaper; name: string }[] = [
  { id: 'dusk-shrine', name: 'Dusk Shrine' },
  { id: 'neon-rain', name: 'Neon Rain' },
  { id: 'blueprint', name: 'Blueprint' },
  { id: 'signal-lines', name: 'Signal Lines' },
  { id: 'system', name: 'Windows glass' },
]

export const GLASS_DEFAULT: GlassSettings = { on: false, wallpaper: 'dusk-shrine', dim: 20, blur: 14 }
export const DIM_STEPS = [0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60]

export type Surface = 'clear' | 'frost'
export const BASE: Record<Surface, number> = { clear: 0.2, frost: 0.4 }
/** While you're working in a panel it frosts up to at least this. */
export const FOCUS: Record<Surface, number> = { clear: 0.55, frost: 0.72 }
export const MAX_ALPHA = 0.97
/** Behind the desktop's own glass the wallpaper can't be measured, so the panels start more solid. */
export const SYSTEM_ALPHA: Record<Surface, number> = { clear: 0.78, frost: 0.94 }

/**
 * The text halo: stacked glows of the background colour (at 80 %) behind every letter. Interface text gets four layers;
 * code gets two, so letters stay crisp at 14 px. The stylesheet gets them as --halo-ui / --halo-code.
 */
export const HALO_LAYERS = { ui: [1, 4, 10, 18], code: [1, 6] }
export const haloCss = (blurs: number[]) => blurs.map((b) => `0 0 ${b}px var(--halo)`).join(', ')
/**
 * How much those halos cover in the pixels 1–2 px outside each letter (the thinnest 10 %), measured in Chrome at 14 px
 * in Dec 2026. Re-measure if HALO_LAYERS change.
 */
export const HALO_COVER = { ui: 0.21, code: 0.07 }

/** Gentlest first. Dark themes darken and flatten the wallpaper; light themes lighten and flatten it. */
export const TONES: Record<'dark' | 'light', { b: number; c: number }[]> = {
  dark: [
    { b: 1, c: 1 },
    { b: 0.85, c: 0.9 },
    { b: 0.72, c: 0.82 },
    { b: 0.6, c: 0.75 },
    { b: 0.5, c: 0.7 },
  ],
  light: [
    { b: 1, c: 1 },
    { b: 1.06, c: 0.9 },
    { b: 1.12, c: 0.82 },
    { b: 1.18, c: 0.75 },
    { b: 1.24, c: 0.7 },
  ],
}

/** The wallpaper file for a theme: light themes get the daylight version. */
export const wallpaperFile = (w: Wallpaper, dark: boolean) => `/wallpapers/${w}${dark ? '' : '-day'}.svg`
