import { useEffect, useRef } from 'react'

import { type Motion, useMotion } from '@/lib/motion'
import { cn } from '@/lib/utils'

import { Led } from './instruments'

// The presence: how AVEL shows what the agent is doing, at a glance. Two drawings with one set of states:
//   the A, for large spots and the top bar: AVEL's own mark, assembled from its parts. The legs and the crossbar are the
//   modules; the tick at the crossbar's end is the proof. It locks together on a pass, opens a gap when something needs
//   you (the part only you can close), and comes apart when paused.
//   the LED ring, for small spots (the composer key, avatars), a ring of lamps around the agent's avatar.
// The words are never in the drawing: the pill beside it (or nearby text) says them, and is what screen readers read.
// Colour keeps its meaning: `needs` only when something waits on you, green only for a pass, and `verified` (a factory
// receipt checked on this device) gets its own mark, a ring stamped round the tick, so a local pass never looks like it.

export type PresenceState = 'idle' | 'working' | 'needs' | 'done' | 'paused' | 'verified'

/** Runs `draw` every frame while `running`; once otherwise, so a still drawing is still right. */
function useFrame(draw: (t: number, dt: number) => void, running: boolean) {
  const ref = useRef(draw)
  useEffect(() => {
    ref.current = draw
  })
  useEffect(() => {
    let id = 0
    let last = performance.now()
    const tick = (t: number) => {
      ref.current(t, Math.min(64, t - last))
      last = t
      if (running) id = requestAnimationFrame(tick)
    }
    id = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(id)
  }, [running])
}

const TICK: Record<PresenceState, string> = {
  idle: 'currentColor',
  working: 'currentColor',
  needs: 'var(--needs)',
  done: 'var(--ok)',
  paused: 'var(--dim)',
  verified: 'var(--ok)',
}

/** Where the parts go for a state, at time t: the crossbar's slide, the legs' spread, the crossbar's opacity. */
function poseOf(state: PresenceState, t: number, motion: Motion, nudgeAt: number) {
  const live = motion === 'live'
  switch (state) {
    case 'idle':
      // Now and then the crossbar settles a hair, so it reads as alive; only in Live.
      return {
        bar: live && t > nudgeAt && t < nudgeAt + 420 ? 1.6 * Math.sin(((t - nudgeAt) / 420) * Math.PI) : 0,
        legs: 0,
        fade: 1,
      }
    case 'working':
      return live
        ? { bar: 4.5 * Math.sin(t / 260), legs: 1.1 * Math.sin(t / 180), fade: 1 }
        : { bar: 0, legs: 0, fade: 1 }
    case 'needs':
      return { bar: 11, legs: 0, fade: 1 }
    case 'paused':
      return { bar: 7, legs: 2.4, fade: 0.35 }
    default:
      return { bar: 0, legs: 0, fade: 1 }
  }
}

/**
 * AVEL's A, live: the presence for large spots and the top bar. Decorative: say the state in words next to it
 * (PresencePill). `plate` sets it on a raised key, like an app icon; leave it off in a bar.
 */
export function AvelA({
  state,
  size = 72,
  plate = true,
  assemble = false,
  className,
}: {
  state: PresenceState
  size?: number
  plate?: boolean
  /** start in pieces and come together once (the welcome screen): AVEL assembling itself */
  assemble?: boolean
  className?: string
}) {
  const motion = useMotion()
  const legL = useRef<SVGPathElement>(null)
  const legR = useRef<SVGPathElement>(null)
  const bar = useRef<SVGGElement>(null)
  const tick = useRef<SVGRectElement>(null)
  const pose = useRef(assemble ? { bar: 20, legs: 9, fade: 0 } : poseOf(state, 0, 'still', 0))
  const since = useRef(0)
  const nudgeAt = useRef(0)
  useEffect(() => {
    since.current = 0 // set on the next frame
  }, [state])

  useFrame((t, dt) => {
    if (!since.current) since.current = t
    if (!nudgeAt.current || t > nudgeAt.current + 420) nudgeAt.current = t + 5000 + Math.random() * 3000
    const to = poseOf(state, t, motion, nudgeAt.current)
    // A change of state eases in Live and Subtle; the welcome's assembly takes its time.
    const slow = assemble && t - since.current < 1600
    const k = motion === 'still' ? 1 : Math.min(1, dt / (slow ? 260 : 90))
    const p = pose.current
    p.bar += (to.bar - p.bar) * (state === 'working' && motion === 'live' ? 1 : k)
    p.legs += (to.legs - p.legs) * (state === 'working' && motion === 'live' ? 1 : k)
    p.fade += (to.fade - p.fade) * k
    const up = state === 'working' && motion === 'live' ? p.legs : 0
    legL.current?.setAttribute('transform', `translate(${(-p.legs).toFixed(2)} ${up.toFixed(2)})`)
    legR.current?.setAttribute('transform', `translate(${p.legs.toFixed(2)} ${(-up).toFixed(2)})`)
    bar.current?.setAttribute('transform', `translate(${p.bar.toFixed(2)} 0)`)
    bar.current?.style.setProperty('opacity', p.fade.toFixed(2))
    // On a pass the tick drops into place. Waiting on you, it simply stays lit: no pulse.
    const drop =
      state === 'done' || state === 'verified' ? (motion === 'still' ? 1 : Math.min(1, (t - since.current) / 320)) : 1
    const e = 1 - Math.pow(1 - drop, 3)
    tick.current?.setAttribute('transform', `translate(0 ${(24 * (1 - e)).toFixed(2)}) scale(1 ${e.toFixed(3)})`)
  }, motion !== 'still')

  const mark = (
    <svg viewBox="-8 -2 64 52" className="block size-full overflow-visible" aria-hidden="true">
      <path
        ref={legL}
        d="M8 42 L21.5 7 h2.6"
        fill="none"
        stroke="currentColor"
        strokeWidth="5.5"
        strokeLinejoin="miter"
      />
      <path
        ref={legR}
        d="M24 7 h2.5 L40 42"
        fill="none"
        stroke="currentColor"
        strokeWidth="5.5"
        strokeLinejoin="miter"
      />
      <g ref={bar}>
        <rect x="13" y="27" width="33" height="5" fill="currentColor" />
        <rect
          ref={tick}
          x="42"
          y="24"
          width="4"
          height="11"
          style={{ fill: TICK[state], transition: 'fill var(--motion-move) var(--motion-enter-ease)' }}
        />
        {state === 'verified' ? (
          // The factory's receipt, checked here: a stamp ring round the tick.
          <circle
            cx="44"
            cy="29.5"
            r="8.5"
            fill="none"
            stroke="var(--ok)"
            strokeWidth="1.6"
            pathLength={1}
            className="avel-a-stamp"
          />
        ) : null}
      </g>
    </svg>
  )
  return (
    <span
      aria-hidden="true"
      data-slot="avel-a"
      data-state={state}
      className={cn(
        'inline-grid shrink-0 place-items-center text-foreground',
        plate && 'rounded-[28%] bg-key shadow-key',
        className,
      )}
      style={{ width: size, height: size }}
    >
      <span style={{ width: plate ? size * 0.62 : size, height: plate ? size * 0.62 : size }}>{mark}</span>
    </span>
  )
}

const DOTS = 12
const DOT_ON: Record<PresenceState, string> = {
  verified: 'var(--ok)',
  idle: 'var(--lamp-live)',
  working: 'var(--lamp-live)',
  needs: 'var(--needs)',
  done: 'var(--ok)',
  paused: 'var(--lamp-off)',
}

/** The LED ring, for small spots: lamps around its child (usually the agent's avatar). Decorative, like the A. */
export function LedRing({
  state,
  size = 30,
  className,
  children,
}: {
  state: PresenceState
  /** the ring's outer size in px; the child sits in the middle */
  size?: number
  className?: string
  children: React.ReactNode
}) {
  const motion = useMotion()
  const dots = useRef<(SVGCircleElement | null)[]>([])
  const since = useRef(0) // when the state last changed
  useEffect(() => {
    since.current = performance.now()
  }, [state])

  useFrame(
    (t) => {
      const live = motion === 'live'
      const elapsed = t - since.current
      dots.current.forEach((d, i) => {
        if (!d) return
        let lit = false
        let o = 1
        if (state === 'idle') {
          lit = i === 0
          if (live) o = 0.45 + 0.55 * (0.5 + 0.5 * Math.sin((t * 2 * Math.PI) / 5000))
        } else if (state === 'working') {
          // A comet runs round the ring; without Live, a still arc.
          const k = live ? (((t / 70) % DOTS) - i + DOTS) % DOTS : i
          lit = k < 4
          o = live ? 1 - k / 4 : 1
        } else if (state === 'needs') {
          lit = true // every lamp on, steady: a request, not an alarm
        } else if (state === 'done' || state === 'verified') {
          // Fills round once (a change of state, so Subtle shows it too).
          lit = motion === 'still' || i < elapsed / 45
        }
        d.style.fill = lit ? DOT_ON[state] : 'var(--lamp-off)'
        d.style.opacity = String(lit ? o : 1)
      })
    },
    motion === 'live' || (motion === 'subtle' && (state === 'done' || state === 'verified')),
  )

  const r = size / 2 - 2
  return (
    <span
      data-slot="led-ring"
      data-state={state}
      className={cn('relative inline-grid shrink-0 place-items-center', className)}
      style={{ width: size, height: size }}
    >
      <svg aria-hidden="true" viewBox={`0 0 ${size} ${size}`} className="absolute inset-0 size-full">
        {Array.from({ length: DOTS }, (_, i) => {
          const a = (i * 2 * Math.PI) / DOTS
          return (
            <circle
              key={i}
              ref={(el) => {
                dots.current[i] = el
              }}
              cx={size / 2 + r * Math.sin(a)}
              cy={size / 2 - r * Math.cos(a)}
              r={Math.max(1.3, size / 18)}
              style={{ fill: 'var(--lamp-off)' }}
            />
          )
        })}
      </svg>
      {children}
    </span>
  )
}

const PILL_LED = { idle: 'live', working: 'live', needs: 'needs', done: 'ok', paused: 'off', verified: 'ok' } as const

/** The words for the presence, in a capsule key. A status region, so a change is read out once. */
export function PresencePill({
  state,
  children,
  className,
}: {
  state: PresenceState
  children: React.ReactNode
  className?: string
}) {
  return (
    <output
      data-slot="presence-pill"
      aria-live="polite"
      className={cn(
        'inline-flex h-7 max-w-full items-center gap-2 rounded-full bg-key px-3 text-ui shadow-key',
        className,
      )}
    >
      <Led state={PILL_LED[state]} className="size-2" />
      {/* New words fade in over the old place, so a change reads as a change, not a jump. */}
      <span
        key={typeof children === 'string' ? children : state}
        className="animate-in truncate fade-in-0 motion-enter-quick"
      >
        {children}
      </span>
    </output>
  )
}
