import { cn } from '@/lib/utils'

type Lamp = 'off' | 'ok' | 'bad' | 'live' | 'needs'

/**
 * A small indicator lamp: a glass bead lit from inside (a bright core, a darker rim, one highlight) with a soft, steady
 * halo when it's on, and recessed unlit glass when it's off. It never pulses: a lamp that blinks reads as an alarm, and
 * "needs you" is a request, not an alarm. Drawn in app.css (`[data-slot='led']`). Its meaning is always in the text
 * beside it, never in the colour alone.
 */
export function Led({ state, className }: { state: Lamp; className?: string }) {
  return (
    <span
      aria-hidden="true"
      data-slot="led"
      data-state={state}
      className={cn('inline-block size-1.5 shrink-0 rounded-full', className)}
    />
  )
}

/** A row of labelled lamps (TYPE · LINT · TEST · HID). */
export function LedRow({ items }: { items: { label: string; state: Lamp; title: string }[] }) {
  return (
    <ul className="flex items-center gap-3" aria-label="Checks here">
      {items.map((i) => (
        <li key={i.label} className="tracking-label flex items-center gap-1.5 font-mono text-label" title={i.title}>
          <Led state={i.state} className="size-2" />
          {i.label}
          <span className="sr-only">: {i.title}</span>
        </li>
      ))}
    </ul>
  )
}

/** A recessed LCD readout. `sm` sits inside a line of small text (a lease timer, a count in the status bar). */
export function Lcd({
  children,
  className,
  size = 'default',
}: {
  children: React.ReactNode
  className?: string
  size?: 'sm' | 'default'
}) {
  return (
    <span
      data-slot="lcd"
      className={cn(
        'inline-flex items-center rounded-sm bg-lcd font-mono text-label text-lcd-foreground tabular-nums shadow-lcd',
        size === 'sm' ? 'h-4 px-1' : 'h-5 px-1.5',
        className,
      )}
    >
      {children}
    </span>
  )
}
