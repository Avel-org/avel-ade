import type * as React from 'react'

import { cn } from '@/lib/utils'

function Kbd({ className, ...props }: React.ComponentProps<'kbd'>) {
  return (
    <kbd
      data-slot="kbd"
      className={cn(
        'pointer-events-none inline-flex h-5 min-w-5 items-center justify-center rounded-sm border border-border px-1 font-mono text-label text-muted-foreground select-none',
        className,
      )}
      {...props}
    />
  )
}

function KbdGroup({ className, ...props }: React.ComponentProps<'span'>) {
  return <span data-slot="kbd-group" className={cn('inline-flex items-center gap-1', className)} {...props} />
}

/** A raised key with a short name on it (a module's id): the keyboard's look, used as a label. */
function Keycap({ className, ...props }: React.ComponentProps<'span'>) {
  return (
    <span
      data-slot="keycap"
      className={cn(
        'inline-grid h-6 min-w-6 shrink-0 place-items-center rounded-md bg-key px-1 font-mono text-label font-semibold text-foreground shadow-key',
        className,
      )}
      {...props}
    />
  )
}

export { Kbd, KbdGroup, Keycap }
