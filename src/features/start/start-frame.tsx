import type * as React from 'react'

import { AvelMark } from '@/components/brand/avel-mark'
import { NavBack } from '@/components/nav-back'
import { useGlass } from '@/features/glass/use-glass'
import { useTheme } from '@/features/themes/use-theme'
import { cn } from '@/lib/utils'

import { Backdrop } from './backdrop'

/**
 * The screens before the desk (sign in, home, setup) share this frame: the theme, the background image or the backdrop, a
 * thin bar with the mark, and a scrolling middle. `actions` go on the right of the bar. A screen you can arrive at from
 * elsewhere (a receipt, setup, a wrong link) passes `back`: where Back goes when there's nowhere to go back to.
 */
export function StartFrame({
  children,
  actions,
  back,
  className,
}: {
  children: React.ReactNode
  actions?: React.ReactNode
  /** show Back; this is where it goes when the window opened straight here */
  back?: string
  className?: string
}) {
  useTheme()
  useGlass()
  return (
    <div className="relative isolate flex h-full flex-col">
      <div className="glass-backdrop" aria-hidden="true" />
      <Backdrop />
      <header data-glass-surface="clear" className="flex h-12 shrink-0 items-center gap-2.5 px-4">
        {back ? <NavBack up={back} className="-ml-1.5" /> : null}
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
