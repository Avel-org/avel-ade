import { Check, ChevronUp, GitBranch, X } from 'lucide-react'

import { ProviderIcon } from '@/components/brand/provider-icon'
import { Button } from '@/components/ui/button'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { MODES, type Mode, M4 } from '@/demo/m4'
import { AgentKeypad } from '@/features/agent/agent-keypad'
import { cn } from '@/lib/utils'

import { useDesk } from './desk-context'

const chip = 'inline-flex h-7 items-center gap-1.5 rounded-md px-2 text-xs whitespace-nowrap text-muted-foreground'

/**
 * The chips under the input, like the row under Warp's: who drives, who you're talking to, the branch, the checks,
 * what waits on you, and the notices a click leaves. They replace the status bar; when the agent is hidden they sit
 * in a thin bar of their own at the bottom. The row never wraps: the branch drops first when it's narrow. Where the
 * agent runs, and its recoveries, are in Settings and the log.
 */
export function DeskChips({ needs }: { needs: number }) {
  const { mode, setMode, fixed, showOutput, notice, openSheet, roles, agents } = useDesk()
  const driver = roles.driver

  return (
    <>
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
      <AgentKeypad side="top">
        <Button
          variant="ghost"
          size="sm"
          aria-label={`Talking to ${driver}. Choose the driver and advisor`}
          className="font-normal text-muted-foreground hover:text-foreground"
        >
          <ProviderIcon tool={agents.find((a) => a.name === driver)?.tool} size={12} />
          {driver}
          {roles.advisor ? <span className="max-2xl:hidden">· {roles.advisor} advises</span> : null}
          <ChevronUp aria-hidden="true" className="size-3.5" />
        </Button>
      </AgentKeypad>
      {/* the first to go when the column is narrow */}
      <span className={cn(chip, '@max-[34rem]:hidden')}>
        <GitBranch aria-hidden="true" className="size-3.5" />
        <span className="font-mono">{M4.branch}</span>
      </span>
      <Button
        variant="ghost"
        size="sm"
        onClick={() => showOutput(fixed ? 'tests' : 'problems')}
        title="Open the output panel (Ctrl+J)"
        className={cn('font-normal', fixed ? 'text-muted-foreground' : 'text-destructive-foreground')}
      >
        {fixed ? <Check aria-hidden="true" /> : <X aria-hidden="true" />}
        {fixed ? 'No problems' : '1 problem'}
      </Button>
      {/* What waits on you: in the accent only while something does. Opens the Needs you drawer. */}
      <Button
        size="sm"
        variant={needs ? 'needs' : 'ghost'}
        onClick={() => openSheet('needs')}
        title="What needs you, what's running, what's done"
        className={cn('font-normal', !needs && 'text-muted-foreground')}
      >
        {needs ? `${needs} need${needs === 1 ? 's' : ''} you` : 'Nothing needs you'}
      </Button>
      {/* Notices: what a click did, said once, read out by screen readers, gone after 5 seconds. */}
      <output aria-live="polite" className="min-w-0 flex-1 truncate px-2 text-right text-xs text-foreground">
        {notice}
      </output>
    </>
  )
}
