import type * as React from 'react'

import { cn } from '@/lib/utils'

// A data table: rows divided by hairlines, headers as small uppercase labels. Cells stay plain <td>s with their own
// padding, so a row can lay out what it holds.

function Table({ className, ...props }: React.ComponentProps<'table'>) {
  return <table data-slot="table" className={cn('w-full text-ui', className)} {...props} />
}

function TableHeaderRow({ className, ...props }: React.ComponentProps<'tr'>) {
  return (
    <tr
      className={cn(
        'tracking-label border-t border-line-row text-left font-mono text-label text-muted-foreground uppercase',
        className,
      )}
      {...props}
    />
  )
}

function TableHead({ className, ...props }: React.ComponentProps<'th'>) {
  return <th scope="col" className={cn('py-2 pr-4 font-normal', className)} {...props} />
}

export { Table, TableHead, TableHeaderRow }
