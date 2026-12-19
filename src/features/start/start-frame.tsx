import type * as React from 'react'

import { AvelMark } from '@/components/brand/avel-mark'
import { useGlass } from '@/features/glass/use-glass'
import { useDaypart } from '@/features/themes/daypart'
import { useTheme } from '@/features/themes/use-theme'
import { cn } from '@/lib/utils'

import { Backdrop } from './backdrop'

/**
 * The screens before the desk (sign in, home, setup) share this frame: the theme, the glass wallpaper or the backdrop, a
 * thin bar with the mark, and a scrolling middle. `actions` go on the right of the bar.
 */
export function StartFrame({
  children,
  actions,
  className,
}: {
  children: React.ReactNode
  actions?: React.ReactNode
  className?: string
}) {
  useTheme()
  useGlass()
  useDaypart()
  return (
    <div className="relative isolate flex h-full flex-col">
      <Backdrop />
      <div className="glass-backdrop" aria-hidden="true">
        <div className="sig-drift" />
      </div>
      <header data-glass-surface="clear" className="flex h-12 shrink-0 items-center gap-2.5 px-4">
        <AvelMark size={22} />
        <span className="font-semibold tracking-tight">AVEL</span>
        <span className="text-muted-foreground">ADE</span>
        <span className="ml-auto" />
        {actions}
      </header>
      <main className={cn('min-h-0 flex-1 overflow-y-auto', className)}>{children}</main>
    </div>
  )
}

/** A raised card on the start screens. */
export function StartCard({ className, ...props }: React.ComponentProps<'section'>) {
  return (
    <section
      data-glass-surface="frost"
      data-slot="panel"
      className={cn('rounded-xl bg-card p-6 shadow-raised', className)}
      {...props}
    />
  )
}
