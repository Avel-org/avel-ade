import { useCallback, useEffect, useState } from 'react'

// What's open on the desk and how big, remembered on this device. Defaults give the code the most room: the workspace
// and the output panel start closed. Keys (Cmd on a Mac): Ctrl+B the workspace, Ctrl+J the output panel, Ctrl+Alt+B
// the agent. Each dock is resized from its own edge (components/ui/resize-handle.tsx).
export type Dock = 'workspace' | 'output' | 'agent'

export interface Layout {
  workspace: boolean
  output: boolean
  agent: boolean
  /** each dock's width (the output panel's height), in px */
  size: Record<Dock, number>
}

export const SIZE: Record<Dock, { min: number; max: number; start: number }> = {
  workspace: { min: 200, max: 420, start: 248 },
  agent: { min: 300, max: 560, start: 340 },
  output: { min: 160, max: 640, start: 300 },
}

const KEY = 'avel.ade.layout'
const DOCKS: Dock[] = ['workspace', 'output', 'agent']
const DEFAULT: Layout = {
  workspace: false,
  output: false,
  agent: true,
  size: { workspace: SIZE.workspace.start, output: SIZE.output.start, agent: SIZE.agent.start },
}

/** A dock's size, kept within its range, in whole px. */
export const clampSize = (dock: Dock, px: number) => Math.round(Math.min(SIZE[dock].max, Math.max(SIZE[dock].min, px)))

/** The kept layout: only booleans and finite numbers are taken, sizes are clamped, anything else is the default. */
export function readLayout(raw: string | null): Layout {
  let v: unknown
  try {
    v = JSON.parse(raw ?? '{}')
  } catch {
    return DEFAULT
  }
  if (!v || typeof v !== 'object') return DEFAULT
  const o = v as Record<string, unknown>
  const size = (o.size && typeof o.size === 'object' ? o.size : {}) as Record<string, unknown>
  const out: Layout = { ...DEFAULT, size: { ...DEFAULT.size } }
  for (const d of DOCKS) {
    if (typeof o[d] === 'boolean') out[d] = o[d]
    const px = size[d]
    if (typeof px === 'number' && Number.isFinite(px)) out.size[d] = clampSize(d, px)
  }
  return out
}

/** The dock a key opens or closes, if any. Alt+B is read by its key's place, since a Mac types ∫ for Option+B. */
export function dockForKey(e: Pick<KeyboardEvent, 'ctrlKey' | 'metaKey' | 'altKey' | 'shiftKey' | 'key' | 'code'>) {
  if (!(e.ctrlKey || e.metaKey) || e.shiftKey) return null
  if (e.altKey) return e.code === 'KeyB' ? 'agent' : null
  return e.key === 'b' ? 'workspace' : e.key === 'j' ? 'output' : null
}

/** Below this width the side docks float over the code, one at a time, instead of squeezing it. */
const NARROW = '(max-width: 1099px)'
const isNarrow = () => typeof matchMedia === 'function' && matchMedia(NARROW).matches

export function useLayout() {
  const [layout, setLayout] = useState<Layout>(() => {
    try {
      return readLayout(localStorage.getItem(KEY))
    } catch {
      return DEFAULT
    }
  })
  const [narrow, setNarrow] = useState(isNarrow)
  useEffect(() => {
    if (typeof matchMedia !== 'function') return
    const mq = matchMedia(NARROW)
    const on = () => setNarrow(mq.matches)
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [])
  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(layout))
    } catch {
      /* not remembered: fine */
    }
  }, [layout])

  const toggle = useCallback(
    (part: Dock, open?: boolean) => {
      setLayout((l) => {
        const next = { ...l, [part]: open ?? !l[part] }
        // Narrow: opening one side dock closes the other, so only one ever floats over the code.
        if (narrow && next[part] && part !== 'output') next[part === 'workspace' ? 'agent' : 'workspace'] = false
        return next
      })
    },
    [narrow],
  )

  const resize = useCallback((dock: Dock, px: number) => {
    setLayout((l) => ({ ...l, size: { ...l.size, [dock]: clampSize(dock, px) } }))
  }, [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const part = dockForKey(e)
      if (!part) return
      e.preventDefault()
      e.stopPropagation()
      toggle(part)
    }
    window.addEventListener('keydown', onKey, true) // capture: before Monaco sees the keys
    return () => window.removeEventListener('keydown', onKey, true)
  }, [toggle])

  // Narrow, with both side docks open (a wide window shrunk): show the agent and keep the workspace for when it's wide.
  const shown = narrow && layout.workspace && layout.agent ? { ...layout, workspace: false } : layout
  return [shown, toggle, narrow, resize] as const
}
