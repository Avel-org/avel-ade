// The ADE's themes. A theme is three colours: a background, an ink and a tint. Everything else is worked out from
// those and checked for contrast, so a theme can't make text unreadable. A theme never touches the signals: `needs`
// (the accent) means "needs you" and nothing else, and green and red mean pass and fail in every theme.
export interface Theme {
  id: string
  name: string
  base: 'dark' | 'light'
  bg: string
  ink: string
  tint: string
}

// AVEL dark and AVEL light are the stylesheet's own values; the rest are worked out.
export const THEMES: Theme[] = [
  { id: 'avel-dark', name: 'AVEL dark', base: 'dark', bg: '#0F1216', ink: '#E6E8EA', tint: '#1D2228' },
  { id: 'avel-light', name: 'AVEL light', base: 'light', bg: '#FAFBFC', ink: '#15181C', tint: '#ECEEF2' },
  // Signal: late-2000s console-dashboard blue, with its own surface details in app.css (html[data-theme^='signal-']).
  { id: 'signal-dark', name: 'Signal dark', base: 'dark', bg: '#0A1A5E', ink: '#E6ECFF', tint: '#4D6BFF' },
  { id: 'signal-light', name: 'Signal light', base: 'light', bg: '#E8EDF8', ink: '#0C1430', tint: '#3B5BDB' },
  { id: 'slate', name: 'Slate', base: 'dark', bg: '#1B2430', ink: '#E4E9EE', tint: '#3F7C85' },
  { id: 'paper', name: 'Paper', base: 'light', bg: '#F4F1EA', ink: '#1E1C19', tint: '#8E7A9E' },
  { id: 'ink', name: 'Ink', base: 'dark', bg: '#0B0C0E', ink: '#ECEDEE', tint: '#9DB4C0' },
  { id: 'contrast', name: 'High contrast', base: 'dark', bg: '#000000', ink: '#FFFFFF', tint: '#FFFFFF' },
  { id: 'dusk-shrine', name: 'Dusk Shrine', base: 'dark', bg: '#1C1533', ink: '#F3ECF6', tint: '#E58A6B' },
  { id: 'neon-rain', name: 'Neon Rain', base: 'dark', bg: '#0C1126', ink: '#E7F0FF', tint: '#C95FB0' },
  { id: 'amber', name: 'Amber terminal', base: 'dark', bg: '#0E0B07', ink: '#FFD9A0', tint: '#B07A2A' },
  { id: 'blueprint', name: 'Blueprint', base: 'dark', bg: '#0F2A4A', ink: '#E8F1FB', tint: '#6FA8DC' },
  { id: 'graphite', name: 'Graphite', base: 'dark', bg: '#1D1E20', ink: '#D9D7D2', tint: '#8B8A82' },
  { id: 'datasheet', name: 'Datasheet', base: 'light', bg: '#F1F0EB', ink: '#1A1C1F', tint: '#4B6E8F' },
]
const OWN_VALUES = ['avel-dark', 'avel-light']

type RGB = [number, number, number]
const rgb = (hex: string): RGB => {
  const h = hex.replace('#', '')
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)) as RGB
}
const hex = (c: RGB) =>
  '#' +
  c
    .map((n) =>
      Math.max(0, Math.min(255, Math.round(n)))
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')
    .toUpperCase()

/** a mixed toward b by t (0..1) */
function mix(a: string, b: string, t: number) {
  const x = rgb(a)
  const y = rgb(b)
  return hex([0, 1, 2].map((i) => x[i] + (y[i] - x[i]) * t) as RGB)
}

const lum = (h: string) => {
  const f = (v: number) => {
    const c = v / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  }
  const [r, g, b] = rgb(h)
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b)
}

/** WCAG 2 contrast ratio */
export function contrast(a: string, b: string) {
  const x = lum(a)
  const y = lum(b)
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
}

/** Move fg toward ink until it reads at `min` against bg. */
function solve(fg: string, bg: string, ink: string, min: number) {
  let c = fg
  for (let i = 0; i < 40 && contrast(c, bg) < min; i++) c = mix(c, ink, 0.08)
  return contrast(c, bg) < min ? ink : c
}

/** The CSS variables a theme sets on <html>. AVEL's own two set none. */
export function derive(t: Theme): Record<string, string> {
  if (OWN_VALUES.includes(t.id)) return {}
  const dark = t.base === 'dark'
  const bg = t.bg
  const ink = solve(t.ink, bg, dark ? '#FFFFFF' : '#000000', 7)
  const deep = dark ? '#000000' : '#FFFFFF'
  const hc = t.id === 'contrast'
  return {
    '--background': bg,
    '--card': bg,
    '--key': dark ? mix(bg, ink, 0.05) : mix(bg, '#FFFFFF', 0.6),
    '--well': mix(bg, deep, dark ? 0.35 : 0.45),
    '--accent': hc ? '#1F1F1F' : mix(bg, t.tint, dark ? 0.28 : 0.22),
    '--slider': dark ? mix(bg, ink, 0.12) : '#FFFFFF',
    '--line-row': mix(bg, ink, hc ? 0.45 : dark ? 0.1 : 0.12),
    '--border': mix(bg, ink, hc ? 0.6 : dark ? 0.13 : 0.17),
    '--input': mix(bg, ink, hc ? 0.7 : dark ? 0.17 : 0.22),
    '--foreground': ink,
    '--foreground-2': solve(mix(ink, bg, 0.14), bg, ink, 7),
    '--muted-foreground': solve(mix(ink, bg, 0.3), bg, ink, 4.5),
    '--dim': solve(mix(ink, bg, 0.38), bg, ink, 4.5),
    '--lamp-off': mix(bg, ink, 0.18),
    '--lamp-live': mix(ink, bg, 0.15),
  }
}

export type ThemeChoice = 'system' | string

/** Resolve a choice to a theme, following the system for 'system'. */
export function resolve(choice: ThemeChoice, systemDark: boolean): Theme {
  if (choice === 'system') return THEMES[systemDark ? 0 : 1]
  return THEMES.find((t) => t.id === choice) ?? THEMES[0]
}

/** Put a theme on <html>: the `dark` class for its base, and its worked-out variables. */
export function apply(t: Theme, root: HTMLElement = document.documentElement) {
  root.classList.toggle('dark', t.base === 'dark')
  root.dataset.theme = t.id
  for (const name of Object.keys(derive(THEMES[2]))) root.style.removeProperty(name) // clear the last theme's values
  for (const [name, value] of Object.entries(derive(t))) root.style.setProperty(name, value)
}

/** The text colours a backdrop is solved for (src/features/glass/contrast.ts). */
export interface ThemeInks {
  background: string
  foreground: string
  muted: string
  dim: string
  extra?: readonly string[]
}

/** AVEL dark and light keep their colours in app.css; these must equal it (glass.test.ts checks). */
export const OWN_INKS: Record<'avel-dark' | 'avel-light', ThemeInks> = {
  'avel-dark': { background: '#0F1216', foreground: '#E6E8EA', muted: '#A3A9B0', dim: '#8F949A' },
  'avel-light': { background: '#FAFBFC', foreground: '#15181C', muted: '#545A63', dim: '#5F656E' },
}

/**
 * The other text colours that sit on the backdrop, by stylesheet block: the signals (needs you, pass, fail) and the
 * code colours a theme sets. These must equal app.css (glass.test.ts checks). Dark themes other than Signal set only
 * the keyword and regexp colours and keep Monaco's string colour (#CE9178).
 */
export const TEXT_COLOURS = {
  signals: {
    light: ['#5C40A8', '#286B25', '#B0233A'],
    dark: ['#BBAEFC', '#62CB55', '#FF6B70'],
    'signal-dark': ['#BBAEFC', '#62CB55', '#FF6B70'],
    'signal-light': ['#5C40A8', '#286B25', '#B0233A'],
  },
  syntax: {
    light: ['#2B53A8', '#16697F', '#15181C', '#4F5763', '#9A4317', '#0E6E4C', '#9C3363'],
    dark: ['#6FAEE8', '#CE9178', '#EA8F8F'],
    'signal-dark': ['#7FD4FF', '#5FD7C8', '#DCE6FF', '#8EA4E8', '#FFC97A', '#9BEDB6', '#FF9FCB'],
    'signal-light': ['#1E3BB8', '#0A6573', '#1A2550', '#43558F', '#8A4204', '#0A6B40', '#A3245F'],
  },
} as const

/** A theme's text colours: Signal themes use their own lists; every other theme uses its base's (light or dark). */
export function inksFor(t: Theme): ThemeInks {
  const list = (t.id === 'signal-dark' || t.id === 'signal-light' ? t.id : t.base) as keyof typeof TEXT_COLOURS.signals
  const extra = [...TEXT_COLOURS.signals[list], ...TEXT_COLOURS.syntax[list]]
  if (t.id === 'avel-dark' || t.id === 'avel-light') return { ...OWN_INKS[t.id], extra }
  const v = derive(t)
  return {
    background: v['--background'],
    foreground: v['--foreground'],
    muted: v['--muted-foreground'],
    dim: v['--dim'],
    extra,
  }
}
