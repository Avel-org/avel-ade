import type * as React from 'react'
import { createContext } from 'react'

import { cn } from '@/lib/utils'

// The rail a thread is drawn on, like a commit graph: the driver's work is the main line (lane 0), a helper's work
// branches off to lane 1 and joins back. Every entry of a thread is a Row on it.

/** Where each lane's line runs, in px from the gutter's left edge. Lane 0 is the driver's. */
export const X = [11, 29]
export const LINE = 'bg-foreground/15'
export const CURVE = 'stroke-foreground/20'

/** What the rail draws on one row: lines that pass straight through, and the row's own lane. */
export interface Rail {
  through: number[]
  /** the row's lane starts at its node and runs on down */
  from?: number
  /** the row's lane ends at its node */
  to?: number
  fork?: [number, number]
  join?: [number, number]
  /** still running: a dashed tail under the node */
  tail?: number
}

/** Set by a thread around an entry built elsewhere (a test run, a review…), so it draws itself as a Row on the rail. */
export const RailCtx = createContext<{ rail: Rail; lane: number } | null>(null)

/** One row of the thread: the rail in the gutter, the node on it, then the entry. */
export function Row({
  rail,
  lane,
  node,
  nodeY = 22,
  label,
  needs,
  className,
  children,
}: {
  rail: Rail
  lane: number
  node: React.ReactNode
  /** the node's centre, from the row's top */
  nodeY?: number
  label: string
  /** the entry that waits on you: the thread offers a way back to it while it's out of view */
  needs?: boolean
  className?: string
  children: React.ReactNode
}) {
  const x = (l: number) => X[l] ?? X[0]
  return (
    <li aria-label={label} data-needs={needs || undefined} className={cn('group/entry relative flex', className)}>
      <div aria-hidden="true" className="relative w-10 shrink-0">
        {rail.through.map((l) => (
          <span key={l} className={cn('absolute inset-y-0 w-px', LINE)} style={{ left: x(l) }} />
        ))}
        {rail.from !== undefined ? (
          <span className={cn('absolute bottom-0 w-px', LINE)} style={{ left: x(rail.from), top: nodeY }} />
        ) : null}
        {rail.to !== undefined ? (
          <span className={cn('absolute top-0 w-px', LINE)} style={{ left: x(rail.to), height: nodeY }} />
        ) : null}
        {rail.fork || rail.join || rail.tail !== undefined ? (
          <svg className="absolute top-0 left-0 overflow-visible" width={40} height={nodeY} fill="none">
            {rail.fork ? (
              <path
                className={CURVE}
                d={`M${x(rail.fork[0]) + 0.5} 0 C${x(rail.fork[0]) + 0.5} ${nodeY * 0.6} ${x(rail.fork[1]) + 0.5} ${nodeY * 0.3} ${x(rail.fork[1]) + 0.5} ${nodeY}`}
              />
            ) : null}
            {rail.join ? (
              <path
                className={CURVE}
                d={`M${x(rail.join[0]) + 0.5} ${nodeY} C${x(rail.join[0]) + 0.5} ${nodeY + 12} ${x(rail.join[1]) + 0.5} ${nodeY + 6} ${x(rail.join[1]) + 0.5} ${nodeY + 20}`}
              />
            ) : null}
            {rail.tail !== undefined ? (
              <line
                className={CURVE}
                strokeDasharray="2 3"
                x1={x(rail.tail) + 0.5}
                x2={x(rail.tail) + 0.5}
                y1={nodeY}
                y2={nodeY + 28}
              />
            ) : null}
          </svg>
        ) : null}
        <span
          className="absolute flex -translate-x-1/2 -translate-y-1/2 items-center justify-center"
          style={{ left: x(lane) + 0.5, top: nodeY }}
        >
          {node}
        </span>
      </div>
      <div className="min-w-0 flex-1 pr-4 text-ui leading-relaxed">{children}</div>
    </li>
  )
}
