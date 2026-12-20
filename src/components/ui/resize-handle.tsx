// A dock's edge, which resizes it: the WAI-ARIA window splitter. It's a focusable separator with a value, as the
// pattern asks; an <hr> can't take focus, so the role is set by hand.
/* oxlint-disable jsx-a11y/prefer-tag-over-role, jsx-a11y/no-noninteractive-tabindex */
import { useRef } from 'react'

import { cn } from '@/lib/utils'

type Edge = 'left' | 'right' | 'top'

/** Which arrow grows the dock: the one pointing out of it. */
const GROW: Record<Edge, string> = { right: 'ArrowRight', left: 'ArrowLeft', top: 'ArrowUp' }
const SHRINK: Record<Edge, string> = { right: 'ArrowLeft', left: 'ArrowRight', top: 'ArrowDown' }

/**
 * Sits on the dock's own hairline (8 px wide, centred on it). Drag it, or Tab to it and use the arrows (Shift for big
 * steps), Home and End; Enter or a double click puts the dock back to its starting size.
 */
export function ResizeHandle({
  edge,
  label,
  value,
  min,
  max,
  start,
  onResize,
  className,
}: {
  /** the dock's side this edge is on */
  edge: Edge
  /** the dock's name, as in "Resize the {label}" */
  label: string
  value: number
  min: number
  max: number
  start: number
  onResize: (px: number) => void
  className?: string
}) {
  const drag = useRef<{ from: number; size: number } | null>(null)
  const sign = edge === 'right' ? 1 : -1
  const across = edge === 'top' ? 'clientY' : 'clientX'
  const set = (px: number) => onResize(Math.round(Math.min(max, Math.max(min, px))))

  return (
    <div
      role="separator"
      aria-label={`Resize the ${label}`}
      aria-orientation={edge === 'top' ? 'horizontal' : 'vertical'}
      aria-valuenow={value}
      aria-valuemin={min}
      aria-valuemax={max}
      tabIndex={0}
      data-slot="resize-handle"
      className={cn(
        'group absolute z-10 touch-none outline-none',
        edge === 'top' ? 'inset-x-0 -top-1 h-2 cursor-row-resize' : 'inset-y-0 w-2 cursor-col-resize',
        edge === 'right' && '-right-1',
        edge === 'left' && '-left-1',
        className,
      )}
      onPointerDown={(e) => {
        if (e.button !== 0) return
        e.currentTarget.setPointerCapture(e.pointerId)
        drag.current = { from: e[across], size: value }
        e.preventDefault()
      }}
      onPointerMove={(e) => {
        if (!drag.current) return
        set(drag.current.size + sign * (e[across] - drag.current.from))
      }}
      onPointerUp={(e) => {
        drag.current = null
        if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId)
      }}
      onPointerCancel={() => {
        drag.current = null
      }}
      onDoubleClick={() => set(start)}
      onKeyDown={(e) => {
        const step = e.shiftKey ? 64 : 16
        let next: number | null = null
        if (e.key === GROW[edge]) next = value + step
        else if (e.key === SHRINK[edge]) next = value - step
        else if (e.key === 'Home') next = min
        else if (e.key === 'End') next = max
        else if (e.key === 'Enter') next = start
        if (next === null) return
        e.preventDefault()
        set(next)
      }}
    >
      <span
        aria-hidden="true"
        className={cn(
          'pointer-events-none absolute bg-ring opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100',
          edge === 'top' ? 'inset-x-0 top-1/2 h-0.5 -translate-y-1/2' : 'inset-y-0 left-1/2 w-0.5 -translate-x-1/2',
        )}
      />
    </div>
  )
}
