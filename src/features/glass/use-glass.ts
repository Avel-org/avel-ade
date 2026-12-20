import { useCallback, useEffect, useMemo, useState } from 'react'

import { type Theme, THEMES } from '@/features/themes/themes'
import { blockSamples, hexToRgb, inksOf, meanOf, type RGB, solveBackdrop } from './contrast'
import {
  GLASS_DEFAULT,
  type GlassSettings,
  MAX_SCRIM,
  MEASURE_WIDTH,
  OWN_IMAGE_WIDTH,
  STRENGTH_STEPS,
  SYSTEM_SCRIM,
  TONES,
  type Wallpaper,
  WALLPAPERS,
  wallpaperFile,
} from './glass'
import GLASS_TABLE from './glass-table.json'
import { liftedInks, liftedVars } from './inks'

const KEY = 'avel.ade.glass'
const IMAGE_KEY = 'avel.ade.backdrop-image'

/** The kept setting, with an old glass value ({on, wallpaper, dim, blur, frost}) moved to the backdrop's shape. */
export function readGlass(raw: string | null): GlassSettings {
  try {
    const v = JSON.parse(raw ?? '{}') as Record<string, unknown>
    if (!v || typeof v !== 'object') return GLASS_DEFAULT
    const known = [...WALLPAPERS.map((w) => w.id), 'own']
    const strength =
      typeof v.strength === 'number' && STRENGTH_STEPS.includes(v.strength) ? v.strength : GLASS_DEFAULT.strength
    return {
      on: typeof v.on === 'boolean' ? v.on : GLASS_DEFAULT.on,
      wallpaper: known.includes(v.wallpaper as string) ? (v.wallpaper as Wallpaper) : GLASS_DEFAULT.wallpaper,
      strength,
    }
  } catch {
    return GLASS_DEFAULT
  }
}

/** True when the system asks for less transparency: the background then stays solid. */
export const glassBlocked = () =>
  typeof matchMedia === 'function' && matchMedia('(prefers-reduced-transparency: reduce)').matches

/** The desktop app (Tauri) can show the system's own glass; a browser can't. */
export const inDesktopApp = () => typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window

/** What an image needs under a theme: the image's tone, the weakest overlay that keeps text readable, and whether it can. */
export interface Need {
  tone: number
  scrim: number
  met: boolean
}

export interface GlassLook {
  /** The image's tone: 0 = untouched, higher = darker (or lighter) and flatter. */
  tone: number
  /** The weakest overlay the theme's text allows. */
  required: number
  /** The overlay in use: at least `required`, more when you turn the strength down. */
  scrim: number
  /** The most image strength the theme's text allows, in %; 0 when none does. */
  maxStrength: number
  /** False when even the strongest overlay can't keep every text colour readable. */
  met: boolean
  /** True while your own image is being measured. */
  measuring: boolean
}

const TABLE = GLASS_TABLE.table as Record<string, Record<string, Need>>

/** What an image needs under a theme: looked up for the built-in images, solved here for your own. Null while measuring. */
export function needFor(wallpaper: Wallpaper, theme: Theme, ownSamples: RGB[] | null): Need | null {
  if (wallpaper === 'system') return { tone: 0, scrim: SYSTEM_SCRIM, met: true }
  if (wallpaper === 'own') {
    if (!ownSamples) return null
    const inks = liftedInks(theme)
    return solveBackdrop(hexToRgb(inks.background), inksOf(inks), ownSamples, TONES[theme.base], MAX_SCRIM)
  }
  return TABLE[wallpaper]?.[theme.id] ?? { tone: 0, scrim: MAX_SCRIM, met: false }
}

/** The look for a setting: the overlay is the stronger of what the text needs and what the strength asks for. */
export function lookFor(settings: GlassSettings, need: Need | null): GlassLook {
  if (!need) return { tone: 0, required: 0.9, scrim: 0.9, maxStrength: 0, met: true, measuring: true }
  const cap = Math.round((1 - need.scrim) * 100)
  const maxStrength = STRENGTH_STEPS.filter((s) => s <= cap).at(-1) ?? 0
  const strength = Math.min(settings.strength, maxStrength)
  return {
    tone: need.tone,
    required: need.scrim,
    scrim: Math.round(Math.max(need.scrim, 1 - strength / 100) * 100) / 100,
    maxStrength,
    met: need.met,
    measuring: false,
  }
}

const distance = (a: RGB, b: RGB) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])

/**
 * Fit the theme: of the themes that keep their text readable over this image (never High contrast), the one that
 * shows the most of it. Close calls go to the current base (light or dark), then to the background nearest the image.
 */
export function fitTheme(wallpaper: Wallpaper, own: RGB[] | null, current: Theme): Theme | null {
  const met = THEMES.filter((t) => t.id !== 'contrast')
    .map((t) => ({ t, need: needFor(wallpaper, t, own) }))
    .filter((x): x is { t: Theme; need: Need } => !!x.need?.met)
  if (!met.length) return null
  const low = Math.min(...met.map((x) => x.need.scrim))
  const mean = own ? meanOf(own) : null
  const near = met
    .filter((x) => x.need.scrim <= low + 0.03)
    .sort(
      (a, b) =>
        Number(b.t.base === current.base) - Number(a.t.base === current.base) ||
        (mean ? distance(hexToRgb(a.t.bg), mean) - distance(hexToRgb(b.t.bg), mean) : 0) ||
        a.need.scrim - b.need.scrim,
    )
  return near[0].t
}

const loadImage = (src: string) =>
  new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('The image could not be read.'))
    img.src = src
  })

/** Draw an image at `width` (never larger than it is) onto a canvas. */
function draw(img: HTMLImageElement, width: number) {
  const w = Math.min(width, img.naturalWidth)
  const h = Math.max(1, Math.round((img.naturalHeight * w) / img.naturalWidth))
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('This browser can’t measure images.')
  ctx.drawImage(img, 0, 0, w, h)
  return { canvas, ctx, w, h }
}

const measure = (img: HTMLImageElement) => {
  const { ctx, w, h } = draw(img, MEASURE_WIDTH)
  return blockSamples(ctx.getImageData(0, 0, w, h).data, w, h, 1)
}

/** Measure a kept image (when the page loads). */
const measureUrl = async (url: string) => measure(await loadImage(url))

/** Your image: downsized to 2560 wide as a JPEG, and measured at 240 wide. */
async function prepareImage(file: File) {
  const src = URL.createObjectURL(file)
  try {
    const img = await loadImage(src)
    const url = draw(img, OWN_IMAGE_WIDTH).canvas.toDataURL('image/jpeg', 0.85)
    return { url, samples: measure(img) }
  } finally {
    URL.revokeObjectURL(src)
  }
}

const readImage = () => {
  try {
    return localStorage.getItem(IMAGE_KEY)
  } catch {
    return null
  }
}

const VARS = ['--wallpaper-night', '--wallpaper-day', '--scrim', '--wp-b', '--wp-c']

/** The background setting, put on <html> as data-glass and CSS variables, and remembered on this device. */
export function useGlass() {
  const [glass, setGlass] = useState<GlassSettings>(() => readGlass(localStorage.getItem(KEY)))
  const [themeId, setThemeId] = useState(() => document.documentElement.dataset.theme ?? 'avel-dark')
  const [ownUrl, setOwnUrl] = useState<string | null>(readImage)
  const [ownSamples, setOwnSamples] = useState<RGB[] | null>(null)

  // Follow the theme: each theme has its own answer.
  useEffect(() => {
    const root = document.documentElement
    const sync = () => setThemeId(root.dataset.theme ?? 'avel-dark')
    sync() // the theme may have been applied after this hook first read it
    const watch = new MutationObserver(sync)
    watch.observe(root, { attributes: true, attributeFilter: ['data-theme'] })
    return () => watch.disconnect()
  }, [])

  // A kept image is measured again when the page loads.
  useEffect(() => {
    if (!ownUrl || ownSamples) return
    let live = true
    measureUrl(ownUrl).then(
      (s) => live && setOwnSamples(s),
      () => undefined, // stays "measuring"; the built-in images still work
    )
    return () => {
      live = false
    }
  }, [ownUrl, ownSamples])

  const theme = THEMES.find((t) => t.id === themeId) ?? THEMES[0]
  // Your image, once gone (it lasted the session only), falls back to the default picture.
  const wallpaper = glass.wallpaper === 'own' && !ownUrl ? GLASS_DEFAULT.wallpaper : glass.wallpaper
  const need = useMemo(() => needFor(wallpaper, theme, ownSamples), [wallpaper, theme, ownSamples])
  const look = lookFor(glass, need)

  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(glass))
    } catch {
      /* not remembered: fine */
    }
    const root = document.documentElement
    const on = glass.on && !glassBlocked() && (wallpaper !== 'system' || inDesktopApp())
    const body = document.body.style
    for (const [name] of liftedVars(theme)) body.removeProperty(name)
    if (!on) {
      delete root.dataset.glass
      for (const v of VARS) root.style.removeProperty(v)
      return
    }
    // The quieter text colours, lifted while an image is on (inks.ts). On <body>: the theme sets its own on <html>.
    for (const [name, value] of liftedVars(theme)) body.setProperty(name, value)
    const tone = TONES[theme.base][look.tone]
    root.dataset.glass = wallpaper === 'system' ? 'system' : 'wallpaper'
    const set = (name: string, value: string | number) => root.style.setProperty(name, String(value))
    // Night art for dark themes, daylight art for light ones; the stylesheet picks by the theme's class.
    const night = wallpaper === 'own' ? ownUrl! : wallpaperFile(wallpaper, true)
    const day = wallpaper === 'own' ? ownUrl! : wallpaperFile(wallpaper, false)
    set('--wallpaper-night', `url('${night}')`)
    set('--wallpaper-day', `url('${day}')`)
    set('--scrim', look.scrim)
    set('--wp-b', tone.b)
    set('--wp-c', tone.c)
  }, [glass, wallpaper, ownUrl, theme, look.tone, look.scrim])

  const update = useCallback((patch: Partial<GlassSettings>) => setGlass((g) => ({ ...g, ...patch })), [])

  /** Use your own image: kept on this device, or for this session if storage is full. */
  const pickImage = useCallback(async (file: File) => {
    const { url, samples } = await prepareImage(file)
    try {
      localStorage.setItem(IMAGE_KEY, url)
    } catch {
      /* too big to keep: it lasts this session */
    }
    setOwnUrl(url)
    setOwnSamples(samples)
    setGlass((g) => ({ ...g, on: true, wallpaper: 'own' }))
  }, [])

  /** The theme that suits this image best, or null when none keeps its text readable. */
  const fit = useCallback(() => fitTheme(wallpaper, ownSamples, theme), [wallpaper, ownSamples, theme])

  return [glass, update, look, { ownUrl, pickImage, fit }] as const
}

export type GlassTools = ReturnType<typeof useGlass>[3]
