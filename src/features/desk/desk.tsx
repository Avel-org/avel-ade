import { useEffect } from 'react'

import { ResizeHandle } from '@/components/ui/resize-handle'

import { enterExitClass, useEnterExit } from '@/lib/motion'
import { cn } from '@/lib/utils'
import { M4, type Mode } from '@/demo/m4'
import type { DeskState } from '@/demo/states'
import { useAgentRun } from '@/features/agent/use-agent-run'
import { useGlass } from '@/features/glass/use-glass'
import { type Dock, type Layout, SIZE, useLayout } from './use-layout'
import type { ThemeChoice } from '@/features/themes/themes'
import { useTheme } from '@/features/themes/use-theme'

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
 * The desk is a stage: the code in the middle, and docks around it that open, close and resize from their own edge.
 * The workspace (Ctrl+B) on the left, the agent (Ctrl+Alt+B) on the right, the output panel (Ctrl+J) under the code;
 * Ctrl+\ shows only the code, and Esc leaves. The mode switch and one next-step key sit on top, the instruments along
 * the bottom. New chrome goes into a dock, the palette or an existing bar, never a new bar (desk.test.tsx counts them).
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
  const [layout, toggle, narrow, resize] = useLayout()
  return (
    <DeskProvider
      mode={mode}
      setMode={onMode}
      demo={demo}
      setDemo={onDemo}
      practice={practice}
      showOutputPanel={() => toggle('output', true)}
    >
      <DeskLayout layout={layout} toggle={toggle} narrow={narrow} resize={resize} />
    </DeskProvider>
  )
}

function DeskLayout({
  layout,
  toggle,
  narrow,
  resize,
}: {
  layout: Layout
  toggle: ReturnType<typeof useLayout>[1]
  /** under 1100 px: side docks float over the code */
  narrow: boolean
  resize: ReturnType<typeof useLayout>[3]
}) {
  const desk = useDesk()
  const { mode, setMode, sugg, focus, toggleFocus } = desk
  const [theme, setTheme] = useTheme()
  const { run, decide, togglePause } = useAgentRun()
  const [glass, setGlass, glassLook, glassTools] = useGlass()
  const driver = desk.roles.driver
  const presence = presenceOf({ mode, run, demo: desk.demo, preflight: desk.preflight, sugg, driver })
  // Side docks slide and fade in, and leave a little faster than they came (see the motion tokens in app.css).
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
  // Picking a Signal theme brings its own image; any other theme leaves the background as it was.
  const pickTheme = (t: ThemeChoice) => {
    setTheme(t)
    // Signal is built around its image, so picking it turns the image on.
    if (t.startsWith('signal-')) setGlass({ on: true, wallpaper: 'signal-lines' })
  }

  // Ctrl+\ shows only the code, and again brings the docks back; Esc leaves too (unless a dialog, menu or list is
  // open, which Esc closes first). Captured, so Monaco doesn't take the keys.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === '\\' && !e.altKey && !e.shiftKey) {
        e.preventDefault()
        e.stopPropagation()
        toggleFocus()
      } else if (
        focus &&
        e.key === 'Escape' &&
        !document.querySelector('[role="dialog"], [role="menu"], [role="listbox"]')
      ) {
        toggleFocus()
      }
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [focus, toggleFocus])

  // A dock's edge, which resizes it (wide windows only: a floating dock keeps its own width).
  const handle = (dock: Dock, edge: 'left' | 'right' | 'top', label: string) =>
    narrow ? null : (
      <ResizeHandle
        edge={edge}
        label={label}
        value={layout.size[dock]}
        {...SIZE[dock]}
        onResize={(px) => resize(dock, px)}
      />
    )

  return (
    <div className="flex h-full flex-col">
      <div className="glass-backdrop" aria-hidden="true" />
      <TopBar
        mode={mode}
        suggestionOpen={mode === 'pair' && sugg === 'open'}
        onMode={setMode}
        workspaceOpen={layout.workspace && !focus}
        onWorkspace={() => toggle('workspace')}
        agentOpen={layout.agent && !focus}
        onAgent={() => toggle('agent')}
        outputOpen={layout.output && !focus}
        onOutput={() => toggle('output')}
        paused={run.paused}
        onPause={togglePause}
        onTakeOver={() => setMode('solo')}
        presence={presence.state}
      />
      <DeskBanner />
      {desk.demo === 'loading' ? (
        <DeskSkeleton workspace={layout.workspace && !focus} agent={layout.agent && !focus} />
      ) : (
        <main className="desk-main relative flex min-h-0 flex-1">
          <h1 className="sr-only">
            {M4.module}, {M4.project}
          </h1>
          {ws.shown ? (
            <div
              className={cn(
                narrow
                  ? 'desk-overlay absolute inset-y-0 left-0 z-20 w-[min(300px,85vw)] shadow-popover'
                  : 'relative max-w-[30vw] shrink-0',
                enterExitClass(ws.phase, 'left', narrow),
              )}
              style={narrow ? undefined : { width: layout.size.workspace }}
            >
              <Workspace className="h-full border-r border-line-row" onHide={() => toggle('workspace', false)} />
              {handle('workspace', 'right', 'workspace')}
            </div>
          ) : null}
          <Editor
            outputOpen={layout.output && !focus}
            onOutput={() => toggle('output')}
            outputHeight={layout.size.output}
            outputHandle={handle('output', 'top', 'output panel')}
          />
          {ag.shown ? (
            <div
              className={cn(
                narrow
                  ? 'desk-overlay absolute inset-y-0 right-0 z-20 w-[min(380px,92vw)] shadow-popover'
                  : 'relative max-w-[40vw] shrink-0',
                enterExitClass(ag.phase, 'right', narrow),
              )}
              style={narrow ? undefined : { width: layout.size.agent }}
            >
              <AgentPane
                className="h-full border-l border-line-row"
                mode={mode}
                run={run}
                presence={presence}
                onDecide={decide}
                onClose={() => toggle('agent', false)}
              />
              {handle('agent', 'left', 'agent')}
            </div>
          ) : null}
        </main>
      )}
      <StatusBar theme={theme} onTheme={pickTheme} glass={glass} needs={waitingCount} />
      <NeedsDrawer items={needs} onGo={goTo} />
      <HandBack />
      <Settings
        theme={theme}
        onTheme={pickTheme}
        glass={glass}
        onGlass={setGlass}
        glassLook={glassLook}
        glassTools={glassTools}
      />
      <Palette theme={theme} onToggle={toggle} onTheme={pickTheme} onGlass={() => setGlass({ on: !glass.on })} />
    </div>
  )
}
