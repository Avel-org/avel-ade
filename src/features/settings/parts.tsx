import type * as React from 'react'

import { cn } from '@/lib/utils'

// The two shapes every Settings tab is built from, so the tabs line up: a Group (a small heading, an optional line
// under it, and its rows in one framed list) and a Row (what it is on the left, its control on the right).

const FRAME = 'divide-y divide-line-row overflow-hidden rounded-lg border border-line-row'

export function Group({
  title,
  description,
  list = false,
  children,
  className,
}: {
  /** rows are items of one list (give each Row `as="li"`) */
  list?: boolean
  /** leave out for a group that its rows already name */
  title?: string
  description?: React.ReactNode
  children: React.ReactNode
  className?: string
}) {
  const id = title ? `group-${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}` : undefined
  return (
    <section aria-labelledby={id} className={cn('space-y-2', className)}>
      {title ? (
        <div className="px-1">
          <h3 id={id} className="text-ui font-semibold">
            {title}
          </h3>
          {description ? <p className="mt-0.5 text-xs leading-5 text-muted-foreground">{description}</p> : null}
        </div>
      ) : null}
      {list ? <ul className={FRAME}>{children}</ul> : <div className={FRAME}>{children}</div>}
    </section>
  )
}

export function Row({
  label,
  hint,
  labelId,
  lead,
  as: Tag = 'div',
  children,
  className,
}: {
  as?: 'div' | 'li'
  label: React.ReactNode
  hint?: React.ReactNode
  /** set when the control is labelled by this row's label (aria-labelledby) */
  labelId?: string
  /** an icon or avatar before the label */
  lead?: React.ReactNode
  /** the control, on the right */
  children?: React.ReactNode
  className?: string
}) {
  return (
    <Tag className={cn('flex min-h-14 items-center gap-3 px-4 py-2.5', className)}>
      {lead}
      <span className="min-w-0 flex-1">
        <span id={labelId} className="block font-medium">
          {label}
        </span>
        {hint ? <span className="block text-xs leading-5 text-muted-foreground">{hint}</span> : null}
      </span>
      {children ? <span className="flex shrink-0 items-center gap-2">{children}</span> : null}
    </Tag>
  )
}
