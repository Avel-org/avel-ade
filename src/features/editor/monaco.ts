import { loader } from '@monaco-editor/react'
import * as monaco from 'monaco-editor'
import EditorWorker from 'monaco-editor/editor/editor.worker?worker'
import JsonWorker from 'monaco-editor/languages/features/json/json.worker?worker'
import TsWorker from 'monaco-editor/languages/features/typescript/ts.worker?worker'

import { longHex } from './long-hex'

// Monaco from the app's own bundle, never a CDN: the ADE works offline.
self.MonacoEnvironment = {
  getWorker: (_id, label) =>
    label === 'typescript' || label === 'javascript'
      ? new TsWorker()
      : label === 'json'
        ? new JsonWorker()
        : new EditorWorker(),
}
loader.config({ monaco })

// The demo files import modules that aren't in the demo, so the editor shows code without red squiggles.
monaco.typescript.typescriptDefaults.setDiagnosticsOptions({ noSemanticValidation: true, noSyntaxValidation: false })

// Read from <body>: over an image, the lifted text colours are set there (glass/inks.ts), and body sees the theme's too.
const css = (name: string) => longHex(getComputedStyle(document.body).getPropertyValue(name))

/** A theme's own code colours (`--syn-*`), where it sets them; otherwise Monaco's. All at least 4.5:1. */
function syntax() {
  const pairs = [
    ['keyword', '--syn-keyword'],
    ['identifier', '--syn-ident'],
    ['type', '--syn-type'],
    // Monaco's TypeScript colouring calls any capitalised name a type: Booking, Date, REFUND_WINDOW_HOURS
    ['type.identifier', '--syn-type'],
    ['delimiter', '--syn-punct'],
    ['string', '--syn-string'],
    ['number', '--syn-number'],
    ['regexp', '--syn-regexp'],
  ] as const
  return pairs.flatMap(([token, name]) => {
    const color = css(name)
    return color ? [{ token, foreground: color.replace('#', '') }] : []
  })
}

/** Monaco's theme, read from the app's tokens so it follows whichever theme is on. */
export function defineAvelTheme() {
  const dark = document.documentElement.classList.contains('dark')
  // With a background image the editor is see-through: the backdrop's overlay is solved so code reads at 7:1. The
  // current line, the selection and the indent guides are then the text colour at low alpha, so they fit any image.
  const glass = !!document.documentElement.dataset.glass
  const bg = glass ? '#00000000' : css('--card')
  /** The text colour as hex with an alpha. */
  const ink = (alpha: number) =>
    css('--foreground') +
    Math.round(alpha * 255)
      .toString(16)
      .padStart(2, '0')
  monaco.editor.defineTheme('avel', {
    base: dark ? 'vs-dark' : 'vs',
    inherit: true,
    // Monaco's own comment, number and type colours fall under 4.5:1 on these surfaces; the tokens don't.
    rules: [
      { token: 'comment', foreground: css('--muted-foreground').replace('#', '') },
      { token: 'number', foreground: css('--foreground-2').replace('#', '') },
      { token: 'type', foreground: css('--foreground').replace('#', '') },
      { token: 'type.identifier', foreground: css('--foreground').replace('#', '') },
      // last, so a theme's own colours win
      ...syntax(),
    ],
    colors: {
      'editor.background': bg,
      'editorGutter.background': bg,
      'editor.foreground': css('--foreground'),
      'editorLineNumber.foreground': css('--dim'),
      'editorLineNumber.activeForeground': css('--muted-foreground'),
      'editor.lineHighlightBackground': glass ? ink(0.08) : css('--accent'),
      'editor.lineHighlightBorder': '#00000000',
      'editor.selectionBackground': glass ? ink(0.18) : css('--accent'),
      'editorCursor.foreground': css('--foreground'),
      'editorIndentGuide.background1': glass ? ink(0.1) : css('--line-row'),
      'scrollbarSlider.background': css('--input'),
      'editorOverviewRuler.border': '#00000000',
    },
  })
  monaco.editor.setTheme('avel')
}

export { monaco }
