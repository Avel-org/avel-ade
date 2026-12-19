import type * as React from 'react'

// Behind the start screens (sign in, Missions, take a module, receipts): AVEL's own parts as a quiet backdrop, so the
// pages read as a workbench, not a bare table. Three layers, all aria-hidden and drawn in the theme's ink at a few
// percent: an engineering dot grid that fades out to the edges; a blueprint of AVEL's A in the bottom corner, its
// construction lines and real measurements (the mark is 35 tall, its crossbar 33 by 5, its tick 4 by 11), drawn in once
// and then still; and a few keycaps drifting in the margins.
// It shows only in themes without glass (the wallpaper takes over there); everything moves by CSS animation, so the
// Motion setting and the system's reduce motion stop it (app.css, `.start-backdrop`).

// The mark's geometry (avel-mark.tsx, a 48 grid) at 4×, set 24 in.
const at = (x: number, y: number) => [24 + 4 * x, 24 + 4 * y] as const
const LEGS = `M${at(8, 42)} L${at(21.5, 7)} H${at(26.5, 7)[0]} L${at(40, 42)}`
const [barX, barY] = at(13, 27)
const [tickX, tickY] = at(42, 24)

/** A line that draws itself in, once; `d` is its delay in seconds. */
function Draw({ d, ...props }: React.SVGProps<SVGPathElement> & { d: string; delay?: number }) {
  return <path d={d} pathLength={1} className="start-backdrop-draw" {...props} />
}

function Blueprint() {
  const dim = (
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    label: string,
    tx: number,
    ty: number,
    delay: number,
  ) => (
    <g key={label + tx}>
      <Draw d={`M${x1} ${y1} L${x2} ${y2}`} style={{ animationDelay: `${delay}s` }} />
      <text
        x={tx}
        y={ty}
        textAnchor="middle"
        className="start-backdrop-fade"
        style={{ animationDelay: `${delay + 0.6}s` }}
      >
        {label}
      </text>
    </g>
  )
  return (
    <svg viewBox="0 0 260 260" className="start-backdrop-plan">
      {/* construction: the circle the mark is drawn in, its centre, and its legs' lines run long */}
      <Draw d="M120 24 a96 96 0 1 1 -0.1 0" strokeDasharray="2 3" style={{ animationDelay: '0.2s' }} />
      <Draw d="M120 112 v16 M112 120 h16" style={{ animationDelay: '0.4s' }} />
      <Draw d={`M${at(4, 52.4)} L${at(25.2, -2.6)}`} strokeDasharray="1 3" style={{ animationDelay: '0.6s' }} />
      <Draw d={`M${at(44, 52.4)} L${at(22.8, -2.6)}`} strokeDasharray="1 3" style={{ animationDelay: '0.7s' }} />
      {/* the mark itself, in outline: a wide stroke with the page's colour inside it */}
      <g className="start-backdrop-fade" style={{ animationDelay: '1s' }}>
        <path d={LEGS} fill="none" strokeWidth="22" strokeLinejoin="miter" />
        <path d={LEGS} fill="none" strokeWidth="20.4" strokeLinejoin="miter" className="start-backdrop-knock" />
        <rect x={barX} y={barY} width={132} height={20} fill="none" />
        <rect x={tickX} y={tickY} width={16} height={44} fill="none" />
      </g>
      {/* measurements, in the mark's own units */}
      {dim(56, 236, 184, 236, '32', 120, 246, 1.6)}
      {dim(236, 52, 236, 192, '35', 246, 124, 1.8)}
      {dim(barX, barY - 8, barX + 132, barY - 8, '33', 142, barY - 11, 2)}
      {dim(tickX + 24, tickY, tickX + 24, tickY + 44, '11', tickX + 32, tickY + 25, 2.2)}
    </svg>
  )
}

const KEYS = [
  { label: 'M4', x: '6%', y: '24%', d: 11 },
  { label: 'PRE', x: '9%', y: '58%', d: 14 },
  { label: '↵', x: '4%', y: '82%', d: 12 },
  { label: 'M2', x: '91%', y: '30%', d: 13 },
  { label: 'YOU', x: '88%', y: '52%', d: 10 },
  { label: 'Ctrl K', x: '93%', y: '14%', d: 15 },
]

export function Backdrop() {
  return (
    <div className="start-backdrop" aria-hidden="true">
      <div className="start-backdrop-grid" />
      <Blueprint />
      {KEYS.map((k) => (
        <span
          key={k.label}
          className="start-backdrop-key"
          style={{ left: k.x, top: k.y, animationDuration: `${k.d}s` }}
        >
          {k.label}
        </span>
      ))}
    </div>
  )
}
