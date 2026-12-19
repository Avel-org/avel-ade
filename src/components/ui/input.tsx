import { cva } from 'class-variance-authority'
import type * as React from 'react'

import { cn } from '@/lib/utils'

// A text field, recessed into the surface like the composer. Always give it a visible label (Field does). Heights
// follow the control scale, so a field sits level with the Button beside it: sm 28, default 32, lg 36.
const inputVariants = cva(
  'w-full min-w-0 rounded-md bg-well text-foreground shadow-inset outline-none placeholder:text-muted-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:opacity-50 aria-invalid:ring-[1.5px] aria-invalid:ring-destructive',
  {
    variants: {
      size: { sm: 'h-7 px-2.5 text-xs', default: 'h-8 px-3 text-ui', lg: 'h-9 px-3 text-sm' },
    },
    defaultVariants: { size: 'default' },
  },
)

function Input({
  className,
  size,
  ...props
}: Omit<React.ComponentProps<'input'>, 'size'> & { size?: 'sm' | 'default' | 'lg' }) {
  return <input data-slot="input" className={cn(inputVariants({ size }), className)} {...props} />
}

export { Input }
