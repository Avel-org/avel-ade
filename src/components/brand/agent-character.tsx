import type { PresenceState } from '@/components/presence'

import { type Character, COLOURS, hashOf } from './character'

// The character drawn in SVG, on a 64-unit grid. Its mood follows the agent's state:
//   idle     resting; the lamp is off and, with Motion on Live, it blinks now and then
//   asked    a quick hop the moment you send it something (pass `hop`, a new value for each ask)
//   working  the lamp is lit and, on Live, its eyes read from side to side
//   needs    it leans up toward you and its lamp holds amber, steady: never a pulse
//   done     happy eyes and one small cheer when it gets there
//   paused   eyes closed, a small "z"; it won't touch files
// The motion is CSS in app.css (.agent-char), so Subtle drops the loops (blink, reading) and keeps the one-time moves,
// and Still keeps only the pose. Below 24 px the top and the z are left off: at that size they're noise.
export type Mood = 'idle' | 'working' | 'needs' | 'done' | 'paused'

/** The driver's mood is the run's presence (presenceOf); a checked receipt reads as done. */
export const moodOf = (s: PresenceState): Mood => (s === 'verified' ? 'done' : s)

const TOP_Y = { capsule: 14, key: 16, lens: 14, hex: 12 } as const
const LAMP_Y = { capsule: 51, key: 50, lens: 52, hex: 52 } as const

function Body({ c, fill }: { c: Character; fill: string }) {
  const p = { fill, className: 'char-rim' }
  if (c.body === 'capsule') return <rect x="12" y="14" width="40" height="44" rx="20" {...p} />
  if (c.body === 'key') return <rect x="10" y="16" width="44" height="40" rx="10" {...p} />
  if (c.body === 'lens') return <circle cx="32" cy="36" r="22" {...p} />
  return <polygon points="32,12 53,24 53,48 32,60 11,48 11,24" {...p} />
}

function Top({ c, fill }: { c: Character; fill: string }) {
  const t = TOP_Y[c.body]
  if (c.top === 'antenna')
    return (
      <>
        <line x1="32" y1={t} x2="32" y2={t - 7} className="char-stalk" strokeWidth="1.8" />
        <circle cx="32" cy={t - 9} r="3.2" className="char-lamp" />
      </>
    )
  if (c.top === 'ears')
    return (
      <path
        d={`M17 ${t + 8} L19 ${t - 5} L27 ${t + 2}Z M47 ${t + 8} L45 ${t - 5} L37 ${t + 2}Z`}
        fill={fill}
        className="char-rim"
      />
    )
  if (c.top === 'fin') return <path d={`M24 ${t + 3} Q32 ${t - 10} 40 ${t + 3}Z`} fill={fill} className="char-rim" />
  return null
}

function Eyes({ c, mood }: { c: Character; mood: Mood }) {
  const line = { className: 'char-ink-line', strokeWidth: 2.2, strokeLinecap: 'round' as const, fill: 'none' }
  if (mood === 'paused')
    return c.eyes === 'one' ? (
      <path d="M28.5 36h7" {...line} />
    ) : c.eyes === 'visor' ? (
      <path d="M22 36h20" {...line} />
    ) : (
      <path d="M23.5 36h6M34.5 36h6" {...line} />
    )
  if (mood === 'done')
    return c.eyes === 'one' ? (
      <path d="M28 37.5q4-5 8 0" {...line} />
    ) : (
      <path d="M23.5 37.5q3-4.5 6 0M34.5 37.5q3-4.5 6 0" {...line} />
    )
  if (c.eyes === 'one') return <circle cx="32" cy="35" r="4.2" className="char-ink" />
  if (c.eyes === 'visor')
    return (
      <>
        <rect x="20.5" y="33.5" width="23" height="3.2" rx="1.6" className="char-ink" opacity=".3" />
        <circle cx="32" cy="35.1" r="2.6" className="char-ink" />
      </>
    )
  return (
    <>
      <circle cx="26.5" cy="35" r="3.1" className="char-ink" />
      <circle cx="37.5" cy="35" r="3.1" className="char-ink" />
    </>
  )
}

export function AgentCharacter({
  name,
  character: c,
  size,
  mood = 'idle',
  hop,
}: {
  /** used only to offset its blink, so two agents never blink together */
  name: string
  character: Character
  size: number
  mood?: Mood
  /** change it to make the character hop once (asked to do something) */
  hop?: number | string
}) {
  const fill = COLOURS[c.colour]
  const small = size < 24
  return (
    <svg
      data-slot="agent-character"
      data-mood={mood}
      viewBox={small ? '9 11 46 50' : '5 -1 54 62'}
      width={size}
      height={size}
      aria-hidden="true"
      className="agent-char"
      style={{ ['--char-delay' as string]: `${-(hashOf(name) % 5000)}ms` }}
    >
      {/* key: a new value replays the hop */}
      <g key={hop ?? 'still'} className={hop === undefined ? undefined : 'char-hop'}>
        <g className="char-all">
          {small ? null : <Top c={c} fill={fill} />}
          <Body c={c} fill={fill} />
          <rect x="17" y="26" width="30" height="18" rx="9" className="char-face" />
          <g className="char-eyes" data-loop="">
            <Eyes c={c} mood={mood} />
          </g>
          {c.top === 'antenna' && !small ? null : <circle cx="32" cy={LAMP_Y[c.body]} r="2.4" className="char-lamp" />}
          {mood === 'paused' && !small ? (
            <text x="47" y="16" fontSize="9" fontWeight="600" className="char-z">
              z
            </text>
          ) : null}
        </g>
      </g>
    </svg>
  )
}
