import { Check, ChevronUp, GitBranch, X } from 'lucide-react'

import { ProviderIcon } from '@/components/brand/provider-icon'
import { Button } from '@/components/ui/button'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { MODES, type Mode, M4 } from '@/demo/m4'
import { AgentKeypad } from '@/features/agent/agent-keypad'
import { cn } from '@/lib/utils'

import { useDesk } from './desk-context'

const chip = 'inline-flex h-7 items-center gap-1.5 rounded-md px-2 text-xs whitespace-nowrap text-muted-foreground'

/** Who drives: Pair or Agent drives. */
function ModeSwitch() {
  const { mode, setMode } = useDesk()
  return (
    <ToggleGroup
      type="single"
      value={mode}
      onValueChange={(v) => v && setMode(v as Mode)}
      aria-label="Who drives"
      className="h-7 p-0.5"
    >
      {MODES.map((m) => (
        <ToggleGroupItem key={m.id} value={m.id} className="h-6 px-2 text-xs">
          {m.label}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  )
}

/** Who you're talking to, and the keypad to change the driver and advisor. */
function AgentChip() {
  const { roles, agents } = useDesk()
  const driver = roles.driver
  const tool = agents.find((a) => a.name === driver)
  return (
    <AgentKeypad side="top">
      <Button
        variant="ghost"
        size="sm"
        aria-label={`Talking to ${driver}. Choose the driver and advisor`}
        className="font-normal text-muted-foreground hover:text-foreground"
      >
        <ProviderIcon tool={tool?.tool} size={12} />
        <span className="text-foreground">{driver}</span>
        {roles.advisor ? <span className="@max-[38rem]:hidden">· {roles.advisor} advises</span> : null}
        <ChevronUp aria-hidden="true" className="size-3.5" />
      </Button>
    </AgentKeypad>
  )
}

/** The module's branch. The first to go when the row is narrow. */
function BranchChip({ className }: { className?: string }) {
  return (
    <span className={cn(chip, 'font-mono', className)} title="The module's branch">
      <GitBranch aria-hidden="true" className="size-3.5" />
      {M4.branch}
    </span>
  )
}

/** The local checks: opens Problems while one fails, Tests once they pass. */
function ChecksChip() {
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
function NeedsChip({ needs }: { needs: number }) {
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

/** What a click did, said once, read out by screen readers, gone after 5 seconds. */
function Notice({ className }: { className?: string }) {
  const { notice } = useDesk()
  return (
    <output aria-live="polite" className={cn('min-w-0 truncate text-xs text-foreground', className)}>
      {notice}
    </output>
  )
}

/**
 * The input's parts, after Warp's block: where your words land above it (branch and owned files), the controls under
 * it (who drives, who you're talking to), and on the right what's true now (checks, what needs you).
 */
export function composerParts(needs: number) {
  return {
    context: (
      <>
        <BranchChip className="h-auto gap-1 px-0 text-label" />
        <span aria-hidden="true">·</span>
        <span className="truncate font-mono" title="The files this module owns">
          {M4.owned}
        </span>
        <Notice className="ml-auto pl-3" />
      </>
    ),
    tools: (
      <>
        <ModeSwitch />
        <AgentChip />
      </>
    ),
    status: (
      <>
        <ChecksChip />
        <NeedsChip needs={needs} />
      </>
    ),
  }
}

/**
 * The same parts in one row, for the thin bar at the bottom when the agent is hidden, so nothing they show goes
 * missing. The row never wraps: the branch drops first when it's narrow. Where the agent runs, and its recoveries, are
 * in Settings and the log.
 */
export function DeskChips({ needs }: { needs: number }) {
  return (
    <>
      <ModeSwitch />
      <AgentChip />
      <BranchChip className="@max-[34rem]:hidden" />
      <ChecksChip />
      <NeedsChip needs={needs} />
      <Notice className="flex-1 px-2 text-right" />
    </>
  )
}
