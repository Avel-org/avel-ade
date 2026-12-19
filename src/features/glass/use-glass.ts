import { useCallback, useEffect, useState } from 'react'

import {
  DIM_STEPS,
  FOCUS,
  GLASS_DEFAULT,
  type GlassSettings,
  HALO_LAYERS,
  haloCss,
  MAX_ALPHA,
  type Surface,
  SYSTEM_ALPHA,
  TONES,
  wallpaperFile,
} from './glass'
import GLASS_TABLE from './glass-table.json'

const KEY = 'avel.ade.glass'

const read = (): GlassSettings => {
  try {
    return { ...GLASS_DEFAULT, ...(JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<GlassSettings>) }
  } catch {
    return GLASS_DEFAULT
  }
}

/** True when the system asks for less transparency, or the engine can't blur: glass then stays solid. */
export const glassBlocked = () =>
  matchMedia('(prefers-reduced-transparency: reduce)').matches ||
  (typeof CSS !== 'undefined' && !CSS.supports('backdrop-filter', 'blur(1px)'))

/** The desktop app (Tauri) can show the system's own glass; a browser can't. */
export const inDesktopApp = () => typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window

export interface GlassLook {
  /** The wallpaper tone: 0 = untouched, higher = softer highlights. */
  tone: number
  alpha: Record<Surface, number>
  focus: Record<Surface, number>
  /** False when even the most solid glass can't reach the targets at this dim; `minDim` is the first dim that can. */
  met: boolean
  minDim: number | null
}

type Row = { tone: number; clear: number; frost: number; met: boolean }
const TABLE = GLASS_TABLE.table as Record<string, Record<string, Record<string, Row>>>
const focusFor = (s: Surface, a: number) => Math.min(MAX_ALPHA, Math.max(FOCUS[s], Math.round((a + 0.3) * 100) / 100))
const look = (alpha: Record<Surface, number>, tone: number, met: boolean, minDim: number | null): GlassLook => ({
  tone,
  alpha,
  focus: { clear: focusFor('clear', alpha.clear), frost: focusFor('frost', alpha.frost) },
  met,
  minDim,
})

/** The glass for a wallpaper, theme and dim: worked out ahead of time (scripts/glass/table.ts), looked up here. */
export function glassFor(settings: GlassSettings, themeId: string): GlassLook {
  const rows = TABLE[settings.wallpaper]?.[themeId]
  if (settings.wallpaper === 'system' || !rows) return look(SYSTEM_ALPHA, 0, true, null)
  const dim = DIM_STEPS.reduce((a, b) => (Math.abs(b - settings.dim) < Math.abs(a - settings.dim) ? b : a))
  const row = rows[dim]
  const minDim = DIM_STEPS.find((d) => rows[d].met) ?? null
  return look({ clear: row.clear, frost: row.frost }, row.tone, row.met, minDim)
}

const VARS = [
  '--wallpaper-night',
  '--wallpaper-day',
  '--glass-dim',
  '--glass-blur',
  '--wp-b',
  '--wp-c',
  '--halo-ui',
  '--halo-code',
  '--glass-clear',
  '--glass-clear-focus',
  '--glass-frost',
  '--glass-frost-focus',
]

/** The glass setting, put on <html> as data-glass and CSS variables, and remembered on this device. */
export function useGlass() {
  const [glass, setGlass] = useState<GlassSettings>(read)
  const [themeId, setThemeId] = useState(() => document.documentElement.dataset.theme ?? 'avel-dark')

  // Follow the theme: the table has an answer per theme.
  useEffect(() => {
    const root = document.documentElement
    const sync = () => setThemeId(root.dataset.theme ?? 'avel-dark')
    sync() // the theme may have been applied after this hook first read it
    const watch = new MutationObserver(sync)
    watch.observe(root, { attributes: true, attributeFilter: ['data-theme'] })
    return () => watch.disconnect()
  }, [])

  const result = glassFor(glass, themeId)

  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(glass))
    } catch {
      /* not remembered: fine */
    }
    const root = document.documentElement
    const on = glass.on && (glass.wallpaper !== 'system' || inDesktopApp())
    if (!on) {
      delete root.dataset.glass
      for (const v of VARS) root.style.removeProperty(v)
      return
    }
    const dark = root.classList.contains('dark')
    const tone = TONES[dark ? 'dark' : 'light'][result.tone]
    root.dataset.glass = glass.wallpaper === 'system' ? 'system' : 'wallpaper'
    const set = (name: string, value: string | number) => root.style.setProperty(name, String(value))
    // Night art for dark themes, daylight art for light ones; the stylesheet picks by the theme's class.
    set('--wallpaper-night', `url('${wallpaperFile(glass.wallpaper, true)}')`)
    set('--wallpaper-day', `url('${wallpaperFile(glass.wallpaper, false)}')`)
    set('--glass-dim', glass.dim / 100)
    set('--glass-blur', `${glass.blur ?? 14}px`)
    set('--wp-b', tone.b)
    set('--wp-c', tone.c)
    set('--halo-ui', haloCss(HALO_LAYERS.ui))
    set('--halo-code', haloCss(HALO_LAYERS.code))
    // Frost gives the clear panels the frosted panels' opacity: higher than the table's answer, so contrast only rises.
    set('--glass-clear', glass.frost ? result.alpha.frost : result.alpha.clear)
    set('--glass-clear-focus', glass.frost ? result.focus.frost : result.focus.clear)
    set('--glass-frost', result.alpha.frost)
    set('--glass-frost-focus', result.focus.frost)
  }, [glass, result.tone, result.alpha.clear, result.alpha.frost, result.focus.clear, result.focus.frost])

  const update = useCallback((patch: Partial<GlassSettings>) => setGlass((g) => ({ ...g, ...patch })), [])
  return [glass, update, result] as const
}

/** Peek: while held, every panel clears so you see the whole wallpaper. */
export const setPeek = (on: boolean) => {
  const root = document.documentElement
  if (on && root.dataset.glass) root.dataset.glassPeek = ''
  else delete root.dataset.glassPeek
}
