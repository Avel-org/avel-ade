// Everything the glass table depends on, and a hash of it. The table records the hash; a test recomputes it, so
// changing a theme, a wallpaper or a glass constant without rebuilding the table fails the check.
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'

import { BASE, DIM_STEPS, FOCUS, HALO_COVER, MAX_ALPHA, TONES, WALLPAPERS } from '../../src/features/glass/glass.ts'
import { derive, THEMES } from '../../src/features/themes/themes.ts'

const root = new URL('../../', import.meta.url)
const read = (path: string) => readFileSync(new URL(path, root), 'utf8')

/** AVEL dark and light keep their colours in the stylesheet; the other themes are worked out in themes.ts. */
function ownColours(dark: boolean) {
  const css = read('src/styles/app.css')
  const block = css.match(dark ? /\n\.dark \{([\s\S]*?)\n\}/ : /\n:root \{([\s\S]*?)\n\}/)?.[1] ?? ''
  const get = (name: string) => block.match(new RegExp(`\\n\\s*${name}:\\s*(#[0-9a-fA-F]{6});`))?.[1]
  return {
    '--background': get('--background'),
    '--foreground': get('--foreground'),
    '--muted-foreground': get('--muted-foreground'),
    '--dim': get('--dim'),
  }
}

interface ThemeInks {
  id: string
  dark: boolean
  background: string
  foreground: string
  muted: string
  dim: string
}

export function themeInks(): ThemeInks[] {
  return THEMES.map((t) => {
    const dark = t.base === 'dark'
    const v = { ...ownColours(dark), ...derive(t) } as Record<string, string>
    for (const k of ['--background', '--foreground', '--muted-foreground', '--dim'])
      if (!v[k]) throw new Error(`Theme ${t.id} has no ${k}`)
    return {
      id: t.id,
      dark,
      background: v['--background'],
      foreground: v['--foreground'],
      muted: v['--muted-foreground'],
      dim: v['--dim'],
    }
  })
}

export const wallpaperIds = () => WALLPAPERS.filter((w) => w.id !== 'system').map((w) => w.id)
export const wallpaperSvg = (id: string, dark: boolean) => read(`public/wallpapers/${id}${dark ? '' : '-day'}.svg`)

export function inputHash() {
  const svgs = wallpaperIds().flatMap((id) => [wallpaperSvg(id, true), wallpaperSvg(id, false)])
  const consts = { BASE, FOCUS, HALO_COVER, MAX_ALPHA, TONES, DIM_STEPS }
  return createHash('sha256')
    .update(JSON.stringify({ themes: themeInks(), svgs, consts }))
    .digest('hex')
    .slice(0, 16)
}
