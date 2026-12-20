import { Button } from '@/components/ui/button'
import { Kbd } from '@/components/ui/kbd'
import { cn } from '@/lib/utils'

export type Side = 'old' | 'new'

/** A two-way rocker: which version the code shows. One switch, two labelled sides. */
function Rocker({ side, onFlip }: { side: Side; onFlip: () => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={side === 'new'}
      aria-label="Show the suggestion (on) or the code underneath (off)"
      onClick={onFlip}
      className="inline-flex shrink-0 rounded-md bg-well p-0.5 text-xs shadow-inset outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
    >
      {(['old', 'new'] as const).map((s) => (
        <span
          key={s}
          className={cn(
            'rounded-[5px] px-2 py-1 transition-[background-color,box-shadow,color]',
            side === s ? 'bg-slider text-foreground shadow-key' : 'text-muted-foreground',
          )}
        >
          {s === 'old' ? 'Before' : 'After'}
        </span>
      ))}
    </button>
  )
}

/**
 * The agent's suggestion as a small floating bar over the lines it would change: its idea, not code yet. The lines it would change are outlined in the
 * editor; the rocker flips between them and the code underneath; Accept (Ctrl+Enter) keeps it.
 */
export function SuggestionCloud({
  who,
  summary,
  lines,
  side,
  onFlip,
  onReject,
  onAccept,
}: {
  who: string
  summary: string
  lines: number
  side: Side
  onFlip: () => void
  onReject: () => void
  onAccept: () => void
}) {
  return (
    <fieldset className="flex h-full min-w-0 items-end pr-3 pb-1.5 pl-2" aria-label={`${who}’s suggestion`}>
      <div className="flex w-fit max-w-full min-w-0 items-center gap-2.5 rounded-lg bg-popover py-1 pr-1 pl-1.5 shadow-popover">
        <Rocker side={side} onFlip={onFlip} />
        <p className="min-w-0 flex-1 truncate text-ui text-foreground-2">
          <b className="font-medium text-foreground">{who}</b> suggests {summary}
        </p>
        <span className="shrink-0 font-mono text-label text-muted-foreground tabular-nums">
          +{lines} −{lines}
        </span>
        <Button size="sm" variant="ghost" onClick={onReject}>
          Reject
        </Button>
        <Button size="sm" variant="primary" onClick={onAccept}>
          Accept
          <Kbd className="border-primary-foreground/25 text-primary-foreground/80">Ctrl ↵</Kbd>
        </Button>
      </div>
    </fieldset>
  )
}
