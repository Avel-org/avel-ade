// Everything the backdrop table depends on, and a hash of it. The table records the hash; a test recomputes it, so
// changing a theme, an image, a text or code colour, or a backdrop constant without rebuilding the table fails the check.
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'

import { LIFT, MAX_SCRIM, TONES, WALLPAPERS } from '../../src/features/glass/glass.ts'
import { THEMES } from '../../src/features/themes/themes.ts'
import { liftedInks } from '../../src/features/glass/inks.ts'

const root = new URL('../../', import.meta.url)
const read = (path: string) => readFileSync(new URL(path, root), 'utf8')

/** Every theme's text colours as shown over an image (the theme's own, lifted: src/features/glass/inks.ts), as the solver sees them. */
export const themeInks = () => THEMES.map((t) => ({ id: t.id, dark: t.base === 'dark', ...liftedInks(t) }))

export const wallpaperIds = () => WALLPAPERS.filter((w) => w.id !== 'system').map((w) => w.id)
export const wallpaperSvg = (id: string, dark: boolean) => read(`public/wallpapers/${id}${dark ? '' : '-day'}.svg`)

export function inputHash() {
  const svgs = wallpaperIds().flatMap((id) => [wallpaperSvg(id, true), wallpaperSvg(id, false)])
  const consts = { MAX_SCRIM, TONES, LIFT, model: 'backdrop-3' }
  return createHash('sha256')
    .update(JSON.stringify({ themes: themeInks(), svgs, consts }))
    .digest('hex')
    .slice(0, 16)
}
