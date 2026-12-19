import { useCallback, useEffect, useState } from 'react'

// What's open on the desk, remembered on this device. Defaults give the code the most room: the workspace and the
// output panel start closed and open with Ctrl+B and Ctrl+J (Cmd on a Mac).
export interface Layout {
  workspace: boolean
  output: boolean
  agent: boolean
}
const KEY = 'avel.ade.layout'
const DEFAULT: Layout = { workspace: false, output: false, agent: true }

const read = (): Layout => {
  try {
    return { ...DEFAULT, ...(JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Layout>) }
  } catch {
    return DEFAULT
  }
}

/** Below this width the side panels float over the editor, one at a time, instead of squeezing it. */
const NARROW = '(max-width: 1099px)'
const isNarrow = () => typeof matchMedia === 'function' && matchMedia(NARROW).matches

export function useLayout() {
  const [layout, setLayout] = useState<Layout>(read)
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
    (part: keyof Layout, open?: boolean) => {
      setLayout((l) => {
        const next = { ...l, [part]: open ?? !l[part] }
        // Narrow: opening one side panel closes the other, so only one ever floats over the code.
        if (narrow && next[part] && part !== 'output') next[part === 'workspace' ? 'agent' : 'workspace'] = false
        return next
      })
    },
    [narrow],
  )

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey) return
      const part = e.key === 'b' ? 'workspace' : e.key === 'j' ? 'output' : null
      if (!part) return
      e.preventDefault()
      e.stopPropagation()
      toggle(part)
    }
    window.addEventListener('keydown', onKey, true) // capture: before Monaco sees the keys
    return () => window.removeEventListener('keydown', onKey, true)
  }, [toggle])

  // Narrow, with both side panels open (a wide window shrunk): show the agent and keep the workspace for when it's wide.
  const shown = narrow && layout.workspace && layout.agent ? { ...layout, workspace: false } : layout
  return [shown, toggle, narrow] as const
}
