import { Link } from '@tanstack/react-router'
import { PanelLeft, Scan, Search } from 'lucide-react'

import { moodOf } from '@/components/brand/agent-character'
import { AgentAvatar } from '@/components/brand/avatar'
import { AvelA, LedRing, type PresenceState } from '@/components/presence'
import { Beam } from '@/components/beam'
import { Button } from '@/components/ui/button'
import { Kbd, KbdGroup } from '@/components/ui/kbd'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { MODES, type Mode, M4 } from '@/demo/m4'

import { useDesk } from './desk-context'

export function TopBar({
  mode,
  onMode,
  workspaceOpen,
  onWorkspace,
  agentOpen,
  onAgent,
  suggestionOpen,
  paused,
  onPause,
  onTakeOver,
  presence,
}: {
  mode: Mode
  onMode: (m: Mode) => void
  workspaceOpen: boolean
  onWorkspace: () => void
  agentOpen: boolean
  onAgent: () => void
  /** While a suggestion waits, its Accept is the one primary key, so Hand back steps down. */
  suggestionOpen?: boolean
  paused: boolean
  onPause: () => void
  onTakeOver: () => void
  /** the driver's state, shown as the LED ring round its avatar on the Agent key */
  presence: PresenceState
}) {
  const { focus, toggleFocus, openPalette, runPreflight, openSheet, preflight, roles } = useDesk()
  return (
    <header data-glass-surface="clear" aria-label="Top bar" className="flex h-12 shrink-0 items-center gap-3 px-3">
      <Link
        to="/"
        aria-label="Missions"
        title="Missions"
        className="shrink-0 rounded-md outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
      >
        {/* AVEL's A is also the desk's status light: assembled, working, a gap when something needs you */}
        <AvelA state={presence} size={28} plate={false} />
      </Link>
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label="Workspace (Ctrl+B)"
        title="Workspace (Ctrl+B)"
        aria-pressed={workspaceOpen}
        onClick={onWorkspace}
      >
        <PanelLeft />
      </Button>
      <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5">
        <Link to="/" className="truncate text-muted-foreground hover:text-foreground hover:underline max-lg:hidden">
          {M4.project}
        </Link>
        <span aria-hidden="true" className="text-dim max-lg:hidden">
          ›
        </span>
        <span className="truncate font-semibold">{M4.module}</span>
      </nav>

      <div className="flex shrink-0 grow justify-center">
        <ToggleGroup type="single" value={mode} onValueChange={(v) => v && onMode(v as Mode)} aria-label="Who drives">
          {MODES.map((m) => (
            <ToggleGroupItem key={m.id} value={m.id}>
              {m.label}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </div>

      <Button variant="ghost" onClick={() => openPalette('commands')}>
        <Search />
        {/* named "Search and commands Ctrl K": the keys you see are part of the name, so voice control can say them */}
        <span className="sr-only">Search and commands</span>
        <KbdGroup className="max-xl:hidden">
          <Kbd>Ctrl</Kbd>
          <Kbd>K</Kbd>
        </KbdGroup>
      </Button>
      <Button
        variant="ghost"
        aria-label="Focus (Esc leaves)"
        title="Focus: only the code. Esc leaves."
        aria-pressed={focus}
        onClick={toggleFocus}
      >
        <Scan />
        <span className="max-xl:hidden">Focus</span>
      </Button>
      <Button variant="ghost" aria-label="Agent" aria-pressed={agentOpen} onClick={onAgent} className="pl-1">
        <LedRing state={presence} size={26}>
          <AgentAvatar name={roles.driver} size={14} mood={moodOf(presence)} />
        </LedRing>
        <span className="max-xl:hidden">Agent</span>
      </Button>
      {mode === 'agent' ? (
        <>
          <Button aria-pressed={paused} onClick={onPause}>
            {paused ? 'Resume' : 'Pause'}
          </Button>
          <Button variant="primary" onClick={onTakeOver} title="Stop the agent and drive yourself (Solo)">
            Take over
          </Button>
        </>
      ) : (
        <>
          <Beam state={preflight.state === 'running' ? 'working' : 'idle'} className="inline-block rounded-md">
            <Button onClick={runPreflight} loading={preflight.state === 'running'}>
              {preflight.state === 'running' ? 'Running…' : 'Run pre-flight'}
            </Button>
          </Beam>
          <Button variant={suggestionOpen ? 'default' : 'primary'} onClick={() => openSheet('handback')}>
            Hand back
          </Button>
        </>
      )}
    </header>
  )
}
