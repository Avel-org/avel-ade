import Editor from '@monaco-editor/react'
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

import { defineAvelTheme, monaco } from './monaco'

type Ed = monaco.editor.IStandaloneCodeEditor

export interface Mark {
  from: number
  to: number
  kind: 'idea' | 'under'
}

export interface Zone {
  /** The line the room is made under. */
  after: number
  height: number
  node: React.ReactNode
}

/**
 * Code in Monaco. `marks` outline whole lines; `zone` makes room under a line (a Monaco view zone) and renders a
 * React node there, so a bar never covers code and scrolls with it. `onAccept` runs on Ctrl/Cmd+Enter.
 */
export function CodeView({
  path,
  value,
  readOnly,
  marks = [],
  zone,
  onAccept,
  reveal,
  language = 'typescript',
}: {
  path: string
  value: string
  readOnly?: boolean
  marks?: Mark[]
  zone?: Zone
  onAccept?: () => void
  /** scroll to and put the cursor on this line; `n` changes per request */
  reveal?: { line: number; n: number } | null
  language?: string
}) {
  const [ed, setEd] = useState<Ed | null>(null)
  // The view zone's DOM node: made once, handed to Monaco while a zone is open, and the suggestion renders into it.
  const [zoneEl] = useState(() => document.createElement('div'))
  const decos = useRef<monaco.editor.IEditorDecorationsCollection | null>(null)
  const accept = useRef(onAccept)
  useEffect(() => {
    accept.current = onAccept
  })

  // Follow the app's theme: <html> changes class or style when it does.
  useEffect(() => {
    const watch = new MutationObserver(defineAvelTheme)
    watch.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class', 'style', 'data-theme', 'data-glass'],
    })
    return () => watch.disconnect()
  }, [])

  // Keyed by content, so a new array with the same marks doesn't redraw them.
  const marksKey = JSON.stringify(marks)
  useEffect(() => {
    if (!ed) return
    decos.current ??= ed.createDecorationsCollection()
    decos.current.set(
      (JSON.parse(marksKey) as Mark[]).flatMap((m) =>
        Array.from({ length: m.to - m.from + 1 }, (_, i) => {
          const l = m.from + i
          const edge = (l === m.from ? ` avel-${m.kind}-first` : '') + (l === m.to ? ` avel-${m.kind}-last` : '')
          return {
            range: new monaco.Range(l, 1, l, 1),
            options: { isWholeLine: true, className: `avel-${m.kind}${edge}` },
          }
        }),
      ),
    )
  }, [ed, marksKey])

  useEffect(() => {
    if (!ed || !reveal) return
    ed.revealLineInCenter(reveal.line)
    ed.setPosition({ lineNumber: reveal.line, column: 1 })
    ed.focus()
  }, [ed, reveal])

  // A view zone is as wide as the longest line; the bar in it should fit what you can see, or Accept goes off-screen.
  const [seen, setSeen] = useState(0)
  useEffect(() => {
    if (!ed) return
    const size = () => {
      const l = ed.getLayoutInfo()
      setSeen(l.contentWidth - l.verticalScrollbarWidth)
    }
    size()
    const sub = ed.onDidLayoutChange(size)
    return () => sub.dispose()
  }, [ed])

  const after = zone?.after
  const height = zone?.height
  useEffect(() => {
    if (!ed || after == null || height == null) return
    let id = ''
    ed.changeViewZones((z) => {
      id = z.addZone({ afterLineNumber: after, heightInPx: height, domNode: zoneEl, suppressMouseDown: true })
    })
    // Monaco hides its view zones from screen readers, but this zone holds real keys (Accept, Reject): unhide it, or
    // they'd be focusable yet unannounced.
    ed.getDomNode()?.querySelector('.view-zones')?.removeAttribute('aria-hidden')
    ed.revealLineInCenterIfOutsideViewport(after + 2) // keep the bar in view on a small screen
    return () => {
      ed.changeViewZones((z) => z.removeZone(id))
    }
  }, [ed, after, height, zoneEl])

  return (
    <div className="relative min-h-0 flex-1 pl-2">
      <Editor
        path={path}
        value={value}
        language={language}
        theme="avel"
        loading={null}
        beforeMount={defineAvelTheme}
        onMount={(e, m) => {
          setEd(e)
          void document.fonts.ready.then(() => m.editor.remeasureFonts()) // Geist Mono may land after the first paint
          e.addCommand(m.KeyMod.CtrlCmd | m.KeyCode.Enter, () => accept.current?.())
        }}
        options={{
          readOnly,
          domReadOnly: readOnly,
          ariaLabel: path,
          fontFamily: "'Geist Mono Variable', ui-monospace, monospace",
          fontSize: 13,
          lineHeight: 22,
          letterSpacing: -0.1,
          fontLigatures: true,
          minimap: { enabled: false },
          scrollBeyondLastLine: false,
          renderLineHighlight: 'line',
          renderLineHighlightOnlyWhenFocus: true,
          bracketPairColorization: { enabled: false },
          showUnused: false, // faded 'unused' code drops below readable contrast, worst on glass
          guides: { bracketPairs: false },
          overviewRulerLanes: 0,
          padding: { top: 16, bottom: 16 },
          lineNumbersMinChars: 4,
          lineDecorationsWidth: 20, // room between the numbers and the code
          cursorBlinking: 'smooth',
          cursorSmoothCaretAnimation: 'on',
          cursorWidth: 2,
          smoothScrolling: true,
          scrollbar: { verticalScrollbarSize: 10, horizontalScrollbarSize: 10, useShadows: false },
          matchBrackets: 'near',
          renderFinalNewline: 'on', // the last line's number at full contrast, not Monaco's dimmed 1.8:1
          glyphMargin: false,
          folding: false,
          fixedOverflowWidgets: true,
          // The pinned function header has no background of its own: on glass, the code under it showed through.
          stickyScroll: { enabled: false },
        }}
      />
      {ed && zone
        ? createPortal(<div style={{ width: seen || undefined, height: '100%' }}>{zone.node}</div>, zoneEl)
        : null}
    </div>
  )
}
