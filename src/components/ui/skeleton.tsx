import type * as React from 'react'

import { cn } from '@/lib/utils'

/**
 * A placeholder the shape of what's loading. Still by itself; in Live a slow sheen crosses it (app.css). Put the
 * words ("Opening M4…") on the region around it with aria-busy, not on each block.
 */
export function Skeleton({ className, ...props }: React.ComponentProps<'div'>) {
  return <div data-slot="skeleton" aria-hidden="true" className={cn('rounded-md bg-accent', className)} {...props} />
}
