import type * as React from 'react'

import { cn } from '@/lib/utils'

/**
 * A thin gauge in a recessed track. With a `label` it's a meter screen readers announce; without one it's decoration
 * beside a figure that already says the value (pass `aria-hidden`).
 */
function Meter({
  value,
  max = 1,
  label,
  className,
  barClassName,
  ...props
}: Omit<React.ComponentProps<'span'>, 'children'> & {
  value: number
  max?: number
  label?: string
  /** the fill's colour, when it carries a meaning */
  barClassName?: string
}) {
  const share = Math.max(0, Math.min(1, value / max))
  return (
    <span
      data-slot="meter"
      role={label ? 'meter' : undefined}
      aria-label={label}
      aria-valuenow={label ? value : undefined}
      aria-valuemin={label ? 0 : undefined}
      aria-valuemax={label ? max : undefined}
      className={cn('relative block h-1.5 overflow-hidden rounded-full bg-well shadow-inset', className)}
      {...props}
    >
      <span
        className={cn('absolute inset-y-0 left-0 rounded-full bg-foreground/70', barClassName)}
        style={{ width: `${share * 100}%` }}
      />
    </span>
  )
}

export { Meter }
