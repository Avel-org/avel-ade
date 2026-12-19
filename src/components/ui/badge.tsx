import { cva, type VariantProps } from 'class-variance-authority'
import type * as React from 'react'

import { cn } from '@/lib/utils'

const badgeVariants = cva(
  'tracking-label inline-flex w-fit shrink-0 items-center justify-center gap-1 rounded-sm px-1.5 py-0.5 font-mono text-label whitespace-nowrap [&>svg]:size-3',
  {
    variants: {
      variant: {
        default: 'bg-well text-muted-foreground shadow-inset',
        outline: 'border border-input text-muted-foreground',
        needs: 'bg-needs-wash text-needs-foreground',
      },
    },
    defaultVariants: { variant: 'default' },
  },
)

function Badge({ className, variant, ...props }: React.ComponentProps<'span'> & VariantProps<typeof badgeVariants>) {
  return <span data-slot="badge" className={cn(badgeVariants({ variant }), className)} {...props} />
}

export { Badge }
