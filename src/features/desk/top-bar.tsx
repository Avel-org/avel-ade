import { Link } from '@tanstack/react-router'
import { MessagesSquare, PanelBottom, PanelLeft, Scan, Search } from 'lucide-react'

import { AvelA } from '@/components/presence'
import { Beam } from '@/components/beam'
import { Button } from '@/components/ui/button'
import { Kbd, KbdGroup } from '@/components/ui/kbd'
import { type Mode, M4 } from '@/demo/m4'

import { useDesk } from './desk-context'

/**
 * The title bar, as Warp's: where you are on the left, search in the middle, and on the right the docks as quiet icons
 * and one key for the next step (Run pre-flight, then Hand back once it passes). Who drives lives under the input.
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
}) {
  const { focus, toggleFocus, openPalette, runPreflight, openSheet, preflight } = useDesk()
  const icon = (label: string, pressed: boolean, onClick: () => void, Icon: typeof PanelLeft) => (
    <Button
      variant="ghost"
      size="icon-sm"
      aria-label={label}
      title={label}
      aria-pressed={pressed}
      onClick={onClick}
      className="text-muted-foreground hover:text-foreground aria-pressed:text-foreground"
    >
      <Icon />
    </Button>
  )
  return (
    <header
      data-bar="title"
      data-glass-surface="clear"
      aria-label="Top bar"
      className="grid h-11 shrink-0 grid-cols-[1fr_auto_1fr] items-center gap-3 px-4"
    >
      <div className="flex min-w-0 items-center gap-2.5">
        <Link
          to="/"
          aria-label="Missions"
          title="Missions"
          className="shrink-0 rounded-md outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
        >
          <AvelA state="idle" size={22} plate={false} />
        </Link>
        <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5 text-ui">
          <Link to="/" className="truncate text-muted-foreground hover:text-foreground max-lg:hidden">
            {M4.project}
          </Link>
          <span aria-hidden="true" className="text-dim max-lg:hidden">
            /
          </span>
          <span className="truncate font-medium">{M4.module}</span>
        </nav>
      </div>

      {/* Search in the middle of the bar, as Warp has it. Named with its keys, so voice control can say them. */}
      <Button
        variant="ghost"
        onClick={() => openPalette('commands')}
        className="h-7 w-[min(420px,36vw)] justify-start gap-2 bg-well px-2.5 font-normal text-muted-foreground shadow-[inset_0_0_0_1px_var(--line-row)] hover:text-foreground"
      >
        <Search />
        <span className="flex-1 truncate text-left text-ui">Search files and commands</span>
        <KbdGroup className="max-lg:hidden">
          <Kbd>Ctrl</Kbd>
          <Kbd>K</Kbd>
        </KbdGroup>
      </Button>

      <div className="flex min-w-0 items-center justify-end gap-1">
        {icon('Workspace (Ctrl+B)', workspaceOpen, onWorkspace, PanelLeft)}
        {icon('Agent (Ctrl+Alt+B)', agentOpen, onAgent, MessagesSquare)}
        {icon('Output panel (Ctrl+J)', outputOpen, onOutput, PanelBottom)}
        {icon('Only the code (Ctrl+\\)', focus, toggleFocus, Scan)}
        <span className="w-2" />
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
