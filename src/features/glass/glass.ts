// The backdrop: one image under the whole window, readable by construction.
//
// A theme is a few colours and one picture. The image lies under every part of the window (top bar, docks, editor and
// status bar alike), and one overlay of the theme's background sits on it. The overlay's strength is solved, not
// chosen by eye: body text keeps 7:1 and every other text colour 4.5:1 over the brightest and darkest parts of the
// image (contrast.ts). Panels don't paint; their lines, keys and wells are the text colour at low alpha, so they fit
// any image. Menus, popovers, sheets and the palette stay solid.
//
// The answers for the built-in images are worked out ahead of time (scripts/glass/table.ts, into glass-table.json);
// your own image is measured on this device. This file holds only the constants both sides share, so it imports nothing.

export type Wallpaper = 'dusk-shrine' | 'neon-rain' | 'blueprint' | 'signal-lines' | 'system' | 'own'

export interface GlassSettings {
  /** Background: Solid (false) or Image (true). */
  on: boolean
  wallpaper: Wallpaper
  /** How much of the image shows, in %: one of STRENGTH_STEPS, never past what the theme's text allows. */
  strength: number
}

export const WALLPAPERS: { id: Wallpaper; name: string }[] = [
  { id: 'dusk-shrine', name: 'Dusk Shrine' },
  { id: 'neon-rain', name: 'Neon Rain' },
  { id: 'blueprint', name: 'Blueprint' },
  { id: 'signal-lines', name: 'Signal Lines' },
  { id: 'system', name: 'Windows glass' },
]

export const GLASS_DEFAULT: GlassSettings = { on: false, wallpaper: 'dusk-shrine', strength: 60 }
export const STRENGTH_STEPS = [10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70, 75, 80, 85, 90]

/** Past this the image is gone; Solid is the honest choice. */
export const MAX_SCRIM = 0.97
/** Behind the desktop's own glass the image can't be measured, so the overlay starts strong. */
export const SYSTEM_SCRIM = 0.82

/**
 * Over an image, the quieter text colours move toward the text colour, as Warp's do: secondary text to 85% of the way,
 * line numbers and dim text to 78%, and the signal and code colours 30% toward white (dark themes) or black (light).
 * Measured on Dusk Shrine in AVEL dark, that takes the overlay from 0.73 to 0.37, so about twice as much picture
 * shows, at the same 7:1 and 4.5:1. Solid themes are untouched.
 */
export const LIFT = { muted: 0.85, dim: 0.78, colour: 0.7 }
/** Your own image is downsized to this width before it's kept. */
export const OWN_IMAGE_WIDTH = 2560
/** The width your image is measured at. */
export const MEASURE_WIDTH = 240

/** CSS brightness() then contrast(), gentlest first. Dark themes darken and flatten the image; light ones lighten it. */
export const TONES: Record<'dark' | 'light', { b: number; c: number }[]> = {
  dark: [
    { b: 1, c: 1 },
    { b: 0.8, c: 0.9 },
    { b: 0.65, c: 0.8 },
    { b: 0.5, c: 0.7 },
    { b: 0.4, c: 0.6 },
  ],
  light: [
    { b: 1, c: 1 },
    { b: 1.08, c: 0.88 },
    { b: 1.16, c: 0.78 },
    { b: 1.24, c: 0.68 },
    { b: 1.3, c: 0.6 },
  ],
}

/** The image file for a theme: light themes get the daylight version. */
export const wallpaperFile = (w: Wallpaper, dark: boolean) => `/wallpapers/${w}${dark ? '' : '-day'}.svg`
