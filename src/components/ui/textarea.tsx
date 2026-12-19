import type * as React from 'react'

import { cn } from '@/lib/utils'

/**
 * A multi-line text field. `well` (the default) is recessed like Input; `bare` has no surface of its own, for a field
 * that sits inside a surface that already is one (the composer's capsule). Always give it a visible or sr-only label.
 */
function Textarea({
  className,
  variant = 'well',
  ...props
}: React.ComponentProps<'textarea'> & { variant?: 'well' | 'bare' }) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(
        'w-full min-w-0 resize-none text-ui text-foreground outline-none placeholder:text-muted-foreground disabled:opacity-50',
        variant === 'well'
          ? 'min-h-16 rounded-md bg-well px-3 py-2 shadow-inset focus-visible:ring-[3px] focus-visible:ring-ring/50'
          : 'bg-transparent',
        className,
      )}
      {...props}
    />
  )
}

export { Textarea }
