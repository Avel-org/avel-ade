import type * as React from 'react'

import { cn } from '@/lib/utils'

/**
 * A form field: its visible label, the control, and an optional hint under it. The control keeps its own `id` (the
 * label points at it); when there's a hint, give the control `aria-describedby={`${id}-hint`}` so it's read with it.
 */
function Field({
  id,
  label,
  hint,
  children,
  className,
}: {
  id: string
  label: React.ReactNode
  hint?: React.ReactNode
  children: React.ReactNode
  className?: string
}) {
  return (
    <div data-slot="field" className={cn('space-y-1.5', className)}>
      <label htmlFor={id} className="block text-ui font-medium">
        {label}
      </label>
      {children}
      {hint ? (
        <p id={`${id}-hint`} className="text-xs leading-5 text-muted-foreground">
          {hint}
        </p>
      ) : null}
    </div>
  )
}

export { Field }
