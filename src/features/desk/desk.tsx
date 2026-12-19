import { useEffect } from 'react'

import { enterExitClass, useEnterExit } from '@/lib/motion'
import { cn } from '@/lib/utils'
import { M4, type Mode } from '@/demo/m4'
import type { DeskState } from '@/demo/states'
import { useAgentRun } from '@/features/agent/use-agent-run'
import { useGlass } from '@/features/glass/use-glass'
import { type Layout, useLayout } from './use-layout'
import type { ThemeChoice } from '@/features/themes/themes'
import { useTheme } from '@/features/themes/use-theme'
import { useDaypart } from '@/features/themes/daypart'

import { AgentPane } from '@/features/agent/agent-pane'
import { presenceOf } from '@/features/agent/presence'
import { AT, WINDOW } from '@/features/editor/fix'
import { DeskBanner } from './desk-banner'
import { DeskSkeleton } from './desk-skeleton'
import { DeskProvider, useDesk } from './desk-context'
import { Editor } from '@/features/editor/editor'
import { HandBack } from '@/features/handback/hand-back'
import { NeedsDrawer } from './needs-drawer'
import { type NeedGo, needsOf } from './needs'
import { Palette } from './palette'
import { Settings } from '@/features/settings/settings'
import { StatusBar } from './status-bar'
import { TopBar } from './top-bar'
import { Workspace } from './workspace'

/**
 * The desk: the code in the middle, with the workspace (Ctrl+B) and the agent beside it, the mode switch on top and
 * the instruments along the bottom. Panels are flat and divided by hairlines, so the code gets the room.
 */
export function Desk({
  mode,
  onMode,
  demo,
  onDemo,
  practice = false,
}: {
  mode: Mode
  onMode: (m: Mode) => void
  /** a state to show (demo only) */
  demo?: DeskState
  onDemo: (d: DeskState | undefined) => void
  /** the practice mission (route /missions/practice/…) */
  practice?: boolean
}) {
  const [layout, toggle, narrow] = useLayout()
  return (
    <DeskProvider
      mode={mode}
      setMode={onMode}
      demo={demo}
      setDemo={onDemo}
      practice={practice}
      showOutputPanel={() => toggle('output', true)}
    >
      <DeskLayout layout={layout} toggle={toggle} narrow={narrow} />
    </DeskProvider>
  )
}

function DeskLayout({
  layout,
  toggle,
  narrow,
}: {
  layout: Layout
  toggle: ReturnType<typeof useLayout>[1]
  /** under 1100 px: side panels float over the editor */
  narrow: boolean
}) {
  const desk = useDesk()
  const { mode, setMode, sugg, focus, toggleFocus } = desk
  const [theme, setTheme] = useTheme()
  const { run, decide, togglePause } = useAgentRun()
  const [glass, setGlass, glassLook] = useGlass()
  useDaypart()
  const driver = desk.roles.driver
  const presence = presenceOf({ mode, run, demo: desk.demo, preflight: desk.preflight, sugg, driver })
  // Side panels slide and fade in, and leave a little faster than they came (see the motion tokens in app.css).
  const ws = useEnterExit(layout.workspace && !focus)
  const ag = useEnterExit(layout.agent && !focus)
  const needs = desk.demo === 'no-agents' ? [] : needsOf({ ...desk, run, driver })
  const waitingCount = needs.filter((n) => n.kind === 'needs').length
  // The window's title carries the module and, while something waits on you, a dot and the count (seen in the taskbar).
  useEffect(() => {
    document.title = `${waitingCount ? `● ${waitingCount} · ` : ''}${M4.module} — AVEL`
  }, [waitingCount])
  const goTo = (go: NeedGo) => {
    if (go === 'decision' || go === 'boundary') toggle('agent', true)
    else if (go === 'suggestion') desk.openFile(WINDOW, AT)
    else if (go === 'preflight' || go === 'changes') desk.showOutput(go)
  }
  // Picking a Signal theme brings its own wallpaper; any other theme leaves the wallpaper as it was.
  const pickTheme = (t: ThemeChoice) => {
    setTheme(t)
    // Signal is built around its wallpaper, so picking it turns glass on.
    if (t.startsWith('signal-')) setGlass({ on: true, wallpaper: 'signal-lines' })
  }

  // Focus shows only the code; Esc leaves (unless a menu or sheet is open, which Esc closes first).
  useEffect(() => {
    if (!focus) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !document.querySelector('[role="dialog"], [role="menu"], [role="listbox"]')) {
        toggleFocus()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [focus, toggleFocus])

  return (
    <div className="flex h-full flex-col">
      <div className="glass-backdrop" aria-hidden="true">
        {/* Signal's drifting light; hidden in every other theme. */}
        <div className="sig-drift" />
      </div>
      <TopBar
        mode={mode}
        suggestionOpen={mode === 'pair' && sugg === 'open'}
        onMode={setMode}
        workspaceOpen={layout.workspace && !focus}
        onWorkspace={() => toggle('workspace')}
        agentOpen={layout.agent && !focus}
        onAgent={() => toggle('agent')}
        paused={run.paused}
        onPause={togglePause}
        onTakeOver={() => setMode('solo')}
        presence={presence.state}
      />
      <DeskBanner />
      {desk.demo === 'loading' ? (
        <DeskSkeleton workspace={layout.workspace && !focus} agent={layout.agent && !focus} />
      ) : (
        <main className="desk-main relative flex min-h-0 flex-1 border-y border-line-row">
          <h1 className="sr-only">
            {M4.module}, {M4.project}
          </h1>
          {ws.shown ? (
            <Workspace
              className={cn(
                narrow
                  ? 'desk-overlay absolute inset-y-0 left-0 z-20 w-[min(300px,85vw)] border-r border-line-row shadow-popover'
                  : 'w-[clamp(220px,20vw,272px)] shrink-0 border-r border-line-row',
                enterExitClass(ws.phase, 'left', narrow),
              )}
              onHide={() => toggle('workspace', false)}
            />
          ) : null}
          <Editor outputOpen={layout.output && !focus} onOutput={() => toggle('output')} />
          {ag.shown ? (
            <AgentPane
              className={cn(
                narrow
                  ? 'desk-overlay absolute inset-y-0 right-0 z-20 w-[min(380px,92vw)] border-l border-line-row shadow-popover'
                  : 'w-[clamp(300px,26vw,360px)] shrink-0 border-l border-line-row',
                enterExitClass(ag.phase, 'right', narrow),
              )}
              mode={mode}
              run={run}
              presence={presence}
              onDecide={decide}
              onClose={() => toggle('agent', false)}
            />
          ) : null}
        </main>
      )}
      <StatusBar theme={theme} onTheme={pickTheme} glass={glass} needs={waitingCount} />
      <NeedsDrawer items={needs} onGo={goTo} />
      <HandBack />
      <Settings theme={theme} onTheme={pickTheme} glass={glass} onGlass={setGlass} glassLook={glassLook} />
      <Palette theme={theme} onToggle={toggle} onTheme={pickTheme} onGlass={() => setGlass({ on: !glass.on })} />
    </div>
  )
}
