// The text colours over an image: the theme's own, with the quieter ones lifted toward the text colour (LIFT). The
// table script solves the overlay for these, and use-glass.ts puts the same values on <body>, so what is solved is
// what is shown.
// Relative, with extensions: the table script runs this file in Node too.
import { inksFor, type Theme, type ThemeInks } from '../themes/themes.ts'

import { mixHex } from './contrast.ts'
import { LIFT } from './glass.ts'

/** The CSS variables each lifted colour is written to, in the order inksFor lists them. */
const SIGNAL_VARS = ['--needs-foreground', '--ok-foreground', '--destructive-foreground']
const SYNTAX_VARS = {
  full: ['--syn-keyword', '--syn-type', '--syn-ident', '--syn-punct', '--syn-string', '--syn-number', '--syn-regexp'],
  // dark themes other than Signal set only these three (keyword, Monaco's string, regexp)
  short: ['--syn-keyword', '--syn-string', '--syn-regexp'],
}

export function liftedInks(t: Theme): ThemeInks {
  const own = inksFor(t)
  const toward = t.base === 'dark' ? '#FFFFFF' : '#000000'
  return {
    background: own.background,
    foreground: own.foreground,
    muted: mixHex(own.foreground, own.background, LIFT.muted),
    dim: mixHex(own.foreground, own.background, LIFT.dim),
    extra: (own.extra ?? []).map((c) => mixHex(c, toward, LIFT.colour)),
  }
}

/** The CSS variables and values for a theme's lifted colours. */
export function liftedVars(t: Theme): [string, string][] {
  const l = liftedInks(t)
  const extra = l.extra ?? []
  const syntax = extra.length - SIGNAL_VARS.length === 7 ? SYNTAX_VARS.full : SYNTAX_VARS.short
  return [
    ['--muted-foreground', l.muted],
    ['--dim', l.dim],
    ...[...SIGNAL_VARS, ...syntax].map((name, i): [string, string] => [name, extra[i]]),
  ]
}
