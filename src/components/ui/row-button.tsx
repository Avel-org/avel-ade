import type * as React from 'react'

import { cn } from '@/lib/utils'

/** A whole row that does one thing: a file in a tree, a failing test that opens its line. Full width, left aligned. */
function RowButton({ className, ...props }: React.ComponentProps<'button'>) {
  return (
    <button
      type="button"
      data-slot="row-button"
      className={cn(
        'flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left outline-none hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50 aria-[current=page]:bg-accent',
        className,
      )}
      {...props}
    />
  )
}

export { RowButton }
