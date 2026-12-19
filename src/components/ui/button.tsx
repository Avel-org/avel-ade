import { cva, type VariantProps } from 'class-variance-authority'
import { LoaderCircle } from 'lucide-react'
import { Slot } from 'radix-ui'
import type * as React from 'react'

import { cn } from '@/lib/utils'

// shadcn's Button, styled as AVEL's keys: raised, pressed in when you press them. Heights follow the one control scale
// (sm 28, default 32, lg 36), shared with Input and Select so a field and its button line up.
// `needs` is the key that answers what needs you: the only button allowed the accent.
const buttonVariants = cva(
  "inline-flex shrink-0 items-center justify-center gap-2 rounded-md text-sm font-medium whitespace-nowrap transition-[color,box-shadow,background-color] outline-none select-none focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default: 'bg-key text-foreground shadow-key active:shadow-pressed',
        primary: 'bg-primary text-primary-foreground shadow-key active:shadow-pressed',
        needs: 'bg-key text-needs-foreground shadow-key ring-[1.5px] ring-needs active:shadow-pressed',
        destructive: 'bg-key text-destructive-foreground shadow-key active:shadow-pressed',
        ghost: 'text-foreground hover:bg-accent aria-pressed:bg-accent',
        link: 'text-foreground underline-offset-4 hover:underline',
      },
      size: {
        // 2px less on an icon's side: the icon's box carries its own empty edge (alignment-icon-side-padding)
        default: 'h-8 px-3 has-[>svg:first-child]:pl-2.5 has-[>svg:last-child]:pr-2.5',
        sm: 'h-7 gap-1.5 px-2.5 text-xs has-[>svg:first-child]:pl-2 has-[>svg:last-child]:pr-2',
        lg: 'h-9 px-4',
        icon: 'size-8',
        'icon-sm': 'size-7',
        'icon-xs': 'size-6 rounded-sm',
        // words in a line of text or a bar, no box of their own (with the link or ghost look)
        inline: 'h-auto gap-1.5 rounded-sm p-0 text-[length:inherit]',
      },
    },
    defaultVariants: { variant: 'default', size: 'default' },
  },
)

function Button({
  className,
  variant,
  size,
  asChild = false,
  loading = false,
  disabled,
  children,
  ...props
}: React.ComponentProps<'button'> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean
    /** waiting on what it started: disabled, says it's busy, and shows a turning ring before its words */
    loading?: boolean
  }) {
  const Comp = asChild ? Slot.Root : 'button'
  return (
    <Comp
      data-slot="button"
      data-variant={variant ?? 'default'}
      className={cn(buttonVariants({ variant, size, className }))}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...props}
    >
      {/* a Slot takes exactly one child, so a link styled as a button never gets the ring */}
      {asChild ? (
        children
      ) : (
        <>
          {loading ? <LoaderCircle aria-hidden="true" className="animate-spin" /> : null}
          {children}
        </>
      )}
    </Comp>
  )
}

export { Button }
