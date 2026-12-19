import { BorderBeam, type BorderBeamProps } from 'border-beam'
import type * as React from 'react'
import { useSyncExternalStore } from 'react'

import { useMotion } from '@/lib/motion'

// A travelling or breathing light on a surface's edge, for the Signal themes only (beam-glow-states). It adds
// attention to a state that's already shown in words and semantics; it never carries the meaning by itself. Other
// themes, and the Still motion setting, get the children as they are.

export type BeamState = 'idle' | 'working' | 'waiting' | 'focus'

// Loading above waiting, waiting above focus. One dominant beam per view: callers pick the state that matters most.
const PRESETS: Record<Exclude<BeamState, 'idle'>, Partial<BorderBeamProps>> = {
  // Stronger than the skill's starting values: on Signal's blue glass, an ice beam below about 0.7 doesn't read.
  working: { size: 'pulse-inner', duration: 2.6, strength: 0.8 },
  waiting: { size: 'md', duration: 4.4, strength: 0.75, staticColors: true },
  focus: { size: 'line', duration: 3, strength: 0.7, staticColors: true },
}

const subscribeTheme = (onChange: () => void) => {
  const mo = new MutationObserver(onChange)
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
  return () => mo.disconnect()
}

function useSignal(): 'dark' | 'light' | null {
  const theme = useSyncExternalStore(
    subscribeTheme,
    () => document.documentElement.dataset.theme ?? '',
    () => '',
  )
  return theme === 'signal-dark' ? 'dark' : theme === 'signal-light' ? 'light' : null
}

export function Beam({
  state,
  className,
  children,
}: {
  state: BeamState
  /** on the wrapper: e.g. `block w-full` for a card, `inline-block` for a key. The wrapper clips, so a ring on the
   *  child must be `ring-inset` */
  className?: string
  children: React.ReactNode
}) {
  const signal = useSignal()
  // A beam marks a change of state, so it runs in Live and Subtle; Still (or the system's reduce motion) stops it.
  const reduced = useMotion() === 'still'
  if (!signal) return <>{children}</>
  const preset = state === 'idle' ? PRESETS.waiting : PRESETS[state]
  return (
    <BorderBeam
      {...preset}
      colorVariant="ice"
      theme={signal}
      active={state !== 'idle' && !reduced}
      className={className}
    >
      {children}
    </BorderBeam>
  )
}
