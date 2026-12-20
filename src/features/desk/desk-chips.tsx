import { Check, ChevronUp, X } from 'lucide-react'

import { ProviderIcon } from '@/components/brand/provider-icon'
import { Button } from '@/components/ui/button'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { MODES, type Mode } from '@/demo/m4'
import { AgentKeypad } from '@/features/agent/agent-keypad'
import { cn } from '@/lib/utils'

import { useDesk } from './desk-context'

/**
 * Who drives: Pair or Agent drives. Short words when its row is narrow ("Agent"), so it never pushes out of its box.
 * `quiet` drops the well, for the line under the input: the chosen one is just a soft tint.
 */
export function ModeSwitch({ quiet = false }: { quiet?: boolean }) {
  const { mode, setMode } = useDesk()
  return (
    <ToggleGroup
      type="single"
      value={mode}
      onValueChange={(v) => v && setMode(v as Mode)}
      aria-label="Who drives"
      className={cn('h-7 shrink-0 p-0.5', quiet && 'bg-transparent p-0 shadow-none')}
    >
      {MODES.map((m) => (
        <ToggleGroupItem
          key={m.id}
          value={m.id}
          aria-label={m.label}
          className={cn('h-6 px-2 text-xs', quiet && 'data-[state=on]:bg-accent data-[state=on]:shadow-none')}
        >
          {m.label.split(' ')[0]}
          {m.label.includes(' ') ? (
            // a no-break space: the flex box would drop a plain one
            <span className="@max-[24rem]:hidden">{'\u00a0' + m.label.slice(m.label.indexOf(' ') + 1)}</span>
          ) : null}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  )
}

/** Who you're talking to, and the keypad to change the driver and advisor. */
export function AgentChip({ side = 'top', className }: { side?: 'top' | 'bottom'; className?: string }) {
  const { roles, agents } = useDesk()
  const driver = roles.driver
  const tool = agents.find((a) => a.name === driver)
  return (
    <AgentKeypad side={side}>
      <Button
        variant="ghost"
        size="sm"
        aria-label={`Talking to ${driver}. Choose the driver and advisor`}
        className={cn('min-w-0 font-normal text-muted-foreground hover:text-foreground', className)}
      >
        <ProviderIcon tool={tool?.tool} size={12} />
        <span className="text-foreground">{driver}</span>
        {roles.advisor ? <span className="truncate @max-[30rem]:hidden">· {roles.advisor} advises</span> : null}
        <ChevronUp aria-hidden="true" className="size-3.5" />
      </Button>
    </AgentKeypad>
  )
}

/** The local checks: opens Problems while one fails, Tests once they pass. */
export function ChecksChip() {
  const { fixed, showOutput } = useDesk()
  return (
    <Button
      variant="ghost"
      size="sm"
      onClick={() => showOutput(fixed ? 'tests' : 'problems')}
      title="Open the output panel (Ctrl+J)"
      className={cn('font-normal tabular-nums', fixed ? 'text-muted-foreground' : 'text-destructive-foreground')}
    >
      {fixed ? <Check aria-hidden="true" /> : <X aria-hidden="true" />}
      {fixed ? 'No problems' : '1 problem'}
    </Button>
  )
}

/** What waits on you: in the accent only while something does. Opens the Needs you drawer. */
export function NeedsChip({ needs }: { needs: number }) {
  const { openSheet } = useDesk()
  return (
    <Button
      size="sm"
      variant={needs ? 'needs' : 'ghost'}
      onClick={() => openSheet('needs')}
      title="What needs you, what's running, what's done"
      className={cn('font-normal tabular-nums', !needs && 'text-muted-foreground')}
    >
      {needs ? `${needs} need${needs === 1 ? 's' : ''} you` : 'Nothing needs you'}
    </Button>
  )
}

/**
 * What a click did, as a small toast over the foot of the window: said once, read out by screen readers, gone after
 * 5 seconds. Kept out of the input, so it never crowds it.
 */
export function NoticeToast() {
  const { notice } = useDesk()
  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-16 z-40 flex justify-center px-4">
      <output
        aria-live="polite"
        className={cn(
          'max-w-[min(560px,100%)] rounded-lg bg-popover px-3.5 py-2 text-ui text-popover-foreground shadow-popover',
          notice ? 'animate-in fade-in-0 motion-enter-quick slide-in-from-bottom-1' : 'sr-only',
        )}
      >
        {notice}
      </output>
    </div>
  )
}
