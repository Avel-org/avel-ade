import type * as React from 'react'

import { cn } from '@/lib/utils'

/** A panel of the desk: flat, with a header; the desk divides panels with hairlines. */
export function Panel({
  heading,
  actions,
  className,
  children,
  ...props
}: React.ComponentProps<'section'> & { heading: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <section data-slot="panel" className={cn('flex min-h-0 flex-col bg-card', className)} {...props}>
      <header data-slot="panel-header" className="flex h-10 shrink-0 items-center gap-2 border-b border-line-row px-3">
        <h2 className="min-w-0 flex-1 truncate text-sm font-semibold">{heading}</h2>
        {actions}
      </header>
      {children}
    </section>
  )
}

/** A foldable group inside a panel, with a count or note on the right. */
export function GroupHead({ children, meta }: { children: React.ReactNode; meta?: React.ReactNode }) {
  return (
    <div className="tracking-label flex w-full items-center gap-2 px-3 pt-3.5 pb-1.5 text-label font-semibold text-muted-foreground uppercase">
      <span className="flex-1 text-left">{children}</span>
      {meta ? <span className="font-normal normal-case tabular-nums">{meta}</span> : null}
    </div>
  )
}
