import type * as React from 'react'

import { cn } from '@/lib/utils'

/**
 * A surface pressed into the page: previews, diffs, groups of keys. The one recessed look; give it padding and size.
 * `as="section"` when it's a titled part of the page (give it aria-labelledby).
 */
function Well({ className, as: Tag = 'div', ...props }: React.ComponentProps<'div'> & { as?: 'div' | 'section' }) {
  return <Tag data-slot="well" className={cn('rounded-lg bg-well shadow-inset', className)} {...props} />
}

export { Well }
