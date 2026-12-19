import { useEffect, useState, useSyncExternalStore } from 'react'

// How much the ADE moves. One setting, kept on this device and put on <html> as data-motion:
//   live   everything: the presence breathes and blinks, Signal's light drifts, beams travel
//   subtle nothing moves in the background; a change of state still animates (the A's crossbar sliding, the ring filling)
//          and parts still fade in and out, but nothing travels
//   still  nothing moves, the same as the system's "reduce motion", which always wins
// The stylesheet reads data-motion for CSS motion; components read useMotion() for the motion they draw.

export type Motion = 'live' | 'subtle' | 'still'
export const MOTIONS: { id: Motion; label: string; hint: string }[] = [
  { id: 'live', label: 'Live', hint: 'The presence breathes, light drifts, beams travel' },
  { id: 'subtle', label: 'Subtle', hint: 'Only changes of state move; panels fade' },
  { id: 'still', label: 'Still', hint: 'Nothing moves' },
]

const KEY = 'avel.ade.motion'
const isMotion = (v: unknown): v is Motion => v === 'live' || v === 'subtle' || v === 'still'

/** The chosen setting (not counting the system's reduce motion). */
export function readMotion(): Motion {
  try {
    const v = localStorage.getItem(KEY)
    return isMotion(v) ? v : 'live'
  } catch {
    return 'live'
  }
}

/** Choose a setting: remembered on this device and applied to <html> at once. */
export function setMotion(m: Motion, root: HTMLElement = document.documentElement) {
  try {
    localStorage.setItem(KEY, m)
  } catch {
    /* not remembered: fine */
  }
  root.dataset.motion = m
}

const systemStill = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches

const subscribe = (onChange: () => void) => {
  const mo = new MutationObserver(onChange)
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-motion'] })
  const mq = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null
  mq?.addEventListener('change', onChange)
  return () => {
    mo.disconnect()
    mq?.removeEventListener('change', onChange)
  }
}

const current = (): Motion => {
  if (systemStill()) return 'still'
  const v = document.documentElement.dataset.motion
  return isMotion(v) ? v : 'live'
}

/** The motion in effect now: the setting, or `still` when the system asks for reduced motion. */
export function useMotion(): Motion {
  return useSyncExternalStore(subscribe, current, () => 'live')
}

/** How long a part takes to leave, in ms. Equal to --motion-exit in app.css (tested). */
export const EXIT_MS = 140

/**
 * Keeps a part on screen while it leaves, so it can animate out instead of vanishing. `shown` says whether to render
 * it; `phase` says which animation to give it: 'enter' after it opens, 'exit' while it closes, 'rest' when it was
 * already there on first render (a page that loads with a panel open doesn't slide it in). Reopening mid-exit simply
 * enters again. Under Still nothing waits.
 */
export function useEnterExit(open: boolean) {
  const still = useMotion() === 'still'
  const [was, setWas] = useState(open)
  const [phase, setPhase] = useState<'rest' | 'enter' | 'exit'>('rest')
  // Adjust during render when `open` changes (React's pattern for state that follows a prop).
  if (was !== open) {
    setWas(open)
    setPhase(open ? 'enter' : still ? 'rest' : 'exit')
  }
  useEffect(() => {
    if (phase !== 'exit') return
    const t = setTimeout(() => setPhase('rest'), EXIT_MS)
    return () => clearTimeout(t)
  }, [phase])
  return { shown: open || phase === 'exit', phase }
}

type Edge = 'left' | 'right' | 'top' | 'bottom'
// Written out in full so Tailwind finds every class. Docked parts travel a little; floating ones come from their edge.
const SLIDE: Record<Edge, { near: [string, string]; far: [string, string] }> = {
  left: {
    near: ['slide-in-from-left-3', 'slide-out-to-left-3'],
    far: ['slide-in-from-left-10', 'slide-out-to-left-10'],
  },
  right: {
    near: ['slide-in-from-right-3', 'slide-out-to-right-3'],
    far: ['slide-in-from-right-10', 'slide-out-to-right-10'],
  },
  top: { near: ['slide-in-from-top-1', 'slide-out-to-top-1'], far: ['slide-in-from-top-4', 'slide-out-to-top-4'] },
  bottom: {
    near: ['slide-in-from-bottom-2', 'slide-out-to-bottom-2'],
    far: ['slide-in-from-bottom-6', 'slide-out-to-bottom-6'],
  },
}

/** The classes for a part in `phase`, arriving from (and leaving toward) `edge`. `far` for parts that float. */
export function enterExitClass(phase: 'rest' | 'enter' | 'exit', edge: Edge, far = false) {
  const [inFrom, outTo] = SLIDE[edge][far ? 'far' : 'near']
  if (phase === 'enter') return `animate-in fade-in-0 motion-enter ${inFrom}`
  if (phase === 'exit') return `animate-out fade-out-0 fill-mode-forwards motion-exit ${outTo}`
  return ''
}
