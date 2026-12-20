import { Link } from '@tanstack/react-router'
import { BotMessageSquare, ChevronRight, FolderTree, Maximize2, Search, SquareTerminal } from 'lucide-react'

import { AvelA, type PresenceState } from '@/components/presence'
import { Beam } from '@/components/beam'
import { NavBack } from '@/components/nav-back'
import { Button } from '@/components/ui/button'
import { Kbd, KbdGroup } from '@/components/ui/kbd'
import { type Mode, M4 } from '@/demo/m4'

import { BranchTag, ChecksChip, NeedsChip } from './desk-chips'
import { useDesk } from './desk-context'

/**
 * The title bar, as Warp's: back and where you are on the left, search in the middle, and on the right the panels as
 * one set of toggles (each its own shape: files, agent, terminal, full screen) and one key for the next step (Run
 * pre-flight, then Hand back once it passes). Who drives lives under the input.
 */
export function TopBar({
  mode,
  workspaceOpen,
  onWorkspace,
  outputOpen,
  onOutput,
  agentOpen,
  onAgent,
  suggestionOpen,
  paused,
  onPause,
  onTakeOver,
  needs,
  presence = 'idle',
}: {
  mode: Mode
  workspaceOpen: boolean
  onWorkspace: () => void
  outputOpen: boolean
  onOutput: () => void
  agentOpen: boolean
  onAgent: () => void
  /** While a suggestion waits, its Accept is the one primary key, so the next step steps down. */
  suggestionOpen?: boolean
  paused: boolean
  onPause: () => void
  onTakeOver: () => void
  /** how many things wait on you */
  needs: number
  /** the driver's state: the A moves with it (working, paused, waiting on you) */
  presence?: PresenceState
}) {
  const { focus, toggleFocus, openPalette, runPreflight, openSheet, preflight } = useDesk()
  const icon = (label: string, pressed: boolean, onClick: () => void, Icon: typeof Search) => (
    <Button
      variant="ghost"
      size="icon-xs"
      aria-label={label}
      title={label}
      aria-pressed={pressed}
      onClick={onClick}
      className="text-muted-foreground hover:bg-transparent hover:text-foreground aria-pressed:bg-key aria-pressed:text-foreground aria-pressed:shadow-key [&_svg]:size-3.5"
    >
      <Icon />
    </Button>
  )
  return (
    <header
      data-bar="title"
      data-glass-surface="clear"
      aria-label="Top bar"
      className="grid h-11 shrink-0 grid-cols-[1fr_auto_1fr] items-center gap-4 px-3"
    >
      <div className="flex min-w-0 items-center gap-1.5">
        <Link
          to="/"
          aria-label="Missions"
          title="Missions"
          className="grid size-7 shrink-0 place-items-center rounded-md outline-none hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50"
        >
          <AvelA state={presence} size={18} plate={false} />
        </Link>
        <NavBack />
        <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1 pl-1 text-ui">
          <Link
            to="/"
            className="truncate rounded-sm text-muted-foreground hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50 max-lg:hidden"
          >
            {M4.project}
          </Link>
          <ChevronRight aria-hidden="true" className="size-3.5 shrink-0 text-dim max-lg:hidden" />
          <span aria-current="page" className="truncate font-medium">
            {M4.module}
          </span>
          <BranchTag className="ml-1.5 max-xl:hidden" />
        </nav>
      </div>

      {/* Search in the middle of the bar, as Warp has it. Named with its keys, so voice control can say them. */}
      <Button
        variant="ghost"
        onClick={() => openPalette('commands')}
        className="h-8 w-[min(460px,38vw)] justify-start gap-2 rounded-lg bg-well px-3 font-normal text-muted-foreground shadow-[inset_0_0_0_1px_var(--line-row)] hover:text-foreground"
      >
        <Search />
        <span className="flex-1 truncate text-left text-ui">Search files and commands</span>
        <KbdGroup className="max-lg:hidden">
          <Kbd>Ctrl</Kbd>
          <Kbd>K</Kbd>
        </KbdGroup>
      </Button>

      <div className="flex min-w-0 items-center justify-end gap-3">
        <div
          role="group"
          aria-label="Panels"
          className="flex items-center gap-0.5 rounded-md bg-well p-0.5 shadow-inset"
        >
          {icon('Workspace (Ctrl+B)', workspaceOpen, onWorkspace, FolderTree)}
          {icon('Agent (Ctrl+Alt+B)', agentOpen, onAgent, BotMessageSquare)}
          {icon('Output panel (Ctrl+J)', outputOpen, onOutput, SquareTerminal)}
          <span aria-hidden="true" className="mx-0.5 h-3.5 w-px bg-line-row" />
          {icon('Only the code (Ctrl+\\)', focus, toggleFocus, Maximize2)}
        </div>
        {/* what's true now: the local checks and what waits on you, beside the next step */}
        <div className="flex items-center gap-1">
          <ChecksChip />
          <NeedsChip needs={needs} />
        </div>
        {mode === 'agent' ? (
          <>
            <Button size="sm" aria-pressed={paused} onClick={onPause}>
              {paused ? 'Resume' : 'Pause'}
            </Button>
            <Button
              size="sm"
              variant="primary"
              onClick={onTakeOver}
              title="Stop the agent driving: you decide each change, in Pair"
            >
              Take over
            </Button>
          </>
        ) : preflight.passed ? (
          <Button size="sm" variant={suggestionOpen ? 'default' : 'primary'} onClick={() => openSheet('handback')}>
            Hand back
          </Button>
        ) : (
          <Beam state={preflight.state === 'running' ? 'working' : 'idle'} className="inline-block rounded-md">
            <Button
              size="sm"
              variant={suggestionOpen ? 'default' : 'primary'}
              onClick={runPreflight}
              loading={preflight.state === 'running'}
              title="Hand back comes next, once pre-flight passes. Ctrl+K opens it any time."
            >
              {preflight.state === 'running' ? 'Running…' : 'Run pre-flight'}
            </Button>
          </Beam>
        )}
      </div>
    </header>
  )
}
