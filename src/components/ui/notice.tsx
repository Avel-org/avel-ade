import type * as React from 'react'

import { cn } from '@/lib/utils'

// The two messages a screen shows in place of its content, built the same way: a picture, a heading, a few plain words
// and the one or two things to do. EmptyState says there's nothing here yet; Alert says something went wrong (it's
// announced, role=alert). `centered` fills a pane or card; `inline` sits at the top of a pane's content.

type NoticeProps = {
  /** the picture: the A in the state that fits, or an icon */
  visual?: React.ReactNode
  title: React.ReactNode
  /** the heading level that fits the page outline */
  as?: 'h2' | 'h3'
  /** the buttons: one primary at most */
  actions?: React.ReactNode
  layout?: 'centered' | 'inline'
  children?: React.ReactNode
  className?: string
}

function Notice({
  visual,
  title,
  as: Heading = 'h3',
  actions,
  layout = 'centered',
  children,
  className,
  ...rest
}: NoticeProps & { role?: 'alert' }) {
  const centered = layout === 'centered'
  return (
    <div
      data-slot="notice"
      className={cn(
        'flex flex-col gap-3',
        centered ? 'flex-1 items-center justify-center p-6 text-center' : 'items-start p-3',
        className,
      )}
      {...rest}
    >
      {visual}
      <Heading className={cn('font-semibold', Heading === 'h2' && 'text-base')}>{title}</Heading>
      {children ? (
        <div className={cn('space-y-2 text-ui leading-5 text-foreground-2', centered && 'max-w-sm')}>{children}</div>
      ) : null}
      {actions ? <div className={cn('flex flex-wrap gap-2', centered && 'justify-center')}>{actions}</div> : null}
    </div>
  )
}

/** Something went wrong: what happened, what's safe, the one thing to do. */
function Alert(props: NoticeProps) {
  return <Notice role="alert" {...props} />
}

/** Nothing here yet: what would be here, and how to get it. */
function EmptyState(props: NoticeProps) {
  return <Notice {...props} />
}

export { Alert, EmptyState }
