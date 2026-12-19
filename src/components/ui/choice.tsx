import type * as React from 'react'

import { cn } from '@/lib/utils'

/**
 * One option of a radio group, drawn as a key or a card: a real radio input (hidden, but it's what screen readers and
 * the keyboard use) inside a label that holds everything you see. Group them in a fieldset with a legend.
 * `key` options press in when chosen; `card` options get a ring; `row` options (a list inside a well) turn bold.
 */
function Choice({
  look = 'key',
  checked,
  disabled,
  className,
  children,
  labelProps,
  ...input
}: Omit<React.ComponentProps<'input'>, 'type' | 'children'> & {
  look?: 'key' | 'card' | 'row'
  checked: boolean
  children: React.ReactNode
  /** attributes for the visible part (the label), such as a glass surface */
  labelProps?: Omit<React.ComponentProps<'label'>, 'className' | 'children'> & Record<`data-${string}`, string>
}) {
  return (
    <label
      {...labelProps}
      data-slot="choice"
      className={cn(
        'outline-none has-focus-visible:ring-[3px] has-focus-visible:ring-ring/50',
        look === 'key'
          ? cn(
              'rounded-md transition-[color,box-shadow,background-color]',
              checked ? 'bg-well shadow-pressed' : 'cursor-pointer bg-key shadow-key hover:bg-accent',
            )
          : look === 'card'
            ? cn('cursor-pointer rounded-xl bg-card p-4 shadow-raised', checked && 'ring-[1.5px] ring-ring')
            : cn('cursor-pointer rounded-sm px-1.5 py-1 hover:bg-accent', checked && 'font-medium'),
        disabled && 'cursor-not-allowed opacity-50',
        className,
      )}
    >
      <input type="radio" className="sr-only" checked={checked} disabled={disabled} {...input} />
      {children}
    </label>
  )
}

export { Choice }
