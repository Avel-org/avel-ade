import type * as React from 'react'

import { cn } from '@/lib/utils'

/**
 * A panel of the desk, as Warp draws them: no title you can see (the heading is for screen readers), only a short row
 * of icon actions when it has any. The desk divides panels with one hairline at each edge.
 */
export function Panel({
  heading,
  actions,
  className,
  children,
  ...props
}: React.ComponentProps<'section'> & { heading: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <section data-slot="panel" className={cn('flex min-h-0 flex-col bg-card', className)} {...props}>
      <h2 className="sr-only">{heading}</h2>
      {actions ? (
        <header data-slot="panel-header" className="flex h-9 shrink-0 items-center justify-end gap-0.5 px-2">
          {actions}
        </header>
      ) : null}
      {children}
    </section>
  )
}

/** A foldable group inside a panel, with a count or note on the right. */
export function GroupHead({ children, meta }: { children: React.ReactNode; meta?: React.ReactNode }) {
  return (
    <div className="flex w-full items-center gap-2 px-3 pt-4 pb-1.5 text-xs font-medium text-muted-foreground">
      <span className="flex-1 text-left">{children}</span>
      {meta ? <span className="font-normal tabular-nums">{meta}</span> : null}
    </div>
  )
}
