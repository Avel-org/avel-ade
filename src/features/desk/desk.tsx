import { useEffect, useRef } from 'react'

import { ResizeHandle } from '@/components/ui/resize-handle'

import { enterExitClass, useEnterExit } from '@/lib/motion'
import { cn } from '@/lib/utils'
import { DISPATCH } from '@/demo/dispatch'
import { M4, type Mode } from '@/demo/m4'
import type { DeskState } from '@/demo/states'
import { useAgentRun } from '@/features/agent/use-agent-run'
import { useGlass } from '@/features/glass/use-glass'
import { type Dock, type Layout, SIZE, useLayout } from './use-layout'
import type { ThemeChoice } from '@/features/themes/themes'
import { useTheme } from '@/features/themes/use-theme'

import { PILL } from '@/features/agent/composer'
import { AgentStream } from '@/features/agent/stream'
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
import { AgentChip, ModeSwitch, NoticeToast } from './desk-chips'
import { PresenceDock } from './presence-dock'
import { TopBar } from './top-bar'
import { Workspace } from './workspace'

/**
 * The desk, laid out as Warp's window: the workspace on the left (Ctrl+B), the agent's stream in the middle with the
 * one input at its foot (Ctrl+Alt+B), and the code on the right, with the output panel under it (Ctrl+J). Ctrl+\ shows
 * only the code. Each dock is resized from its edge, and the layout is remembered on this device. One hairline marks
 * each open dock's edge and nothing else; there is no status bar: who drives sits under the input, the checks and
 * what needs you in the top bar, and with the agent hidden its presence floats over the code.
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

  // Alt+0 opens the team thread, Alt+1… each agent's (by key position, so it works on any layout). They wait while a
  // dialog or the palette is open, and while there are no threads. On a Mac, Option types characters and moves by
  // paragraph in text, so there they leave text fields alone.
  const { setThread, thread } = desk
  const threads = desk.demo !== 'no-agents' && desk.demo !== 'agent-failed'
  useEffect(() => {
    if (!threads) return
    const order = ['team', ...DISPATCH.team.map((s) => s.agent)]
    const mac = /Mac|iPhone|iPad/.test(navigator.platform)
    const onKey = (e: KeyboardEvent) => {
      if (!e.altKey || e.ctrlKey || e.metaKey) return
      const target = e.target as HTMLElement | null
      if (document.querySelector('[role="dialog"]')) return
      if (mac && target?.closest?.('input, textarea, [contenteditable="true"]')) return
      // Alt+↑ / Alt+↓ step through the threads, except in the code, where they move lines
      if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        if (target?.closest?.('.monaco-editor')) return
        e.preventDefault()
        const i = order.indexOf(thread)
        setThread(order[(i + (e.key === 'ArrowDown' ? 1 : order.length - 1)) % order.length]!)
        return
      }
      const n = /^Digit(\d)$/.exec(e.code)?.[1]
      if (!n || e.shiftKey) return
      const name = n === '0' ? 'team' : DISPATCH.team[Number(n) - 1]?.agent
      if (!name) return
      e.preventDefault()
      setThread(name)
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [setThread, thread, threads])

  // Opening an agent's thread from the workspace brings the agent panel back if it was hidden.
  const opened = useRef(desk.thread)
  useEffect(() => {
    if (opened.current === desk.thread) return
    opened.current = desk.thread
    toggle('agent', true)
  }, [desk.thread, toggle])

  // Going into only-the-code says once how to come back, in the toast.
  const { notify } = desk
  useEffect(() => {
    if (focus) notify('Only the code. Esc or Ctrl+\\ brings the panels back.')
  }, [focus, notify])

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
        workspaceOpen={layout.workspace && !focus}
        onWorkspace={() => toggle('workspace')}
        agentOpen={layout.agent && !focus}
        onAgent={() => toggle('agent')}
        outputOpen={layout.output && !focus}
        onOutput={() => toggle('output')}
        paused={run.paused}
        onPause={togglePause}
        onTakeOver={() => setMode('pair')}
        needs={waitingCount}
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
              <Workspace
                className="h-full border-r border-line-row"
                onHide={() => toggle('workspace', false)}
                driverNeeds={presence.state === 'needs'}
              />
              {handle('workspace', 'right', 'workspace')}
            </div>
          ) : null}
          {ag.shown ? (
            <div
              className={cn(
                narrow
                  ? 'desk-overlay absolute inset-y-0 left-0 z-20 w-[min(560px,92vw)] shadow-popover'
                  : 'relative max-w-[55vw] shrink-0',
                enterExitClass(ag.phase, 'left', narrow),
              )}
              style={narrow ? undefined : { width: layout.size.agent }}
            >
              <AgentStream
                className="h-full border-r border-line-row"
                mode={mode}
                run={run}
                presence={presence}
                onDecide={decide}
                tools={<ModeSwitch quiet />}
                chip={<AgentChip className={PILL} />}
              />
              {handle('agent', 'right', 'agent')}
            </div>
          ) : null}
          <Editor
            outputOpen={layout.output && !focus}
            onOutput={() => toggle('output')}
            outputHeight={layout.size.output}
            outputHandle={handle('output', 'top', 'output panel')}
          />
          {/* With the agent hidden, the presence floats over the code instead of a status bar: nothing goes missing. */}
          {ag.shown ? null : (
            <PresenceDock presence={presence} items={needs} onGo={goTo} onShowAgent={() => toggle('agent', true)} />
          )}
          <NoticeToast />
        </main>
      )}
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
