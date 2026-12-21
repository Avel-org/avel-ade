import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'

import { type Mode, M4 } from '@/demo/m4'
import type { DeskState } from '@/demo/states'
import { type Check, passed, preflightChecks } from '@/features/handback/preflight'
import { type Live, useLiveSession } from '@/engine/use-live-session'

// Everything the desk's parts share: which files are open, which output tab shows, focus, pre-flight, and the sheets.
// One place, so a click anywhere (the palette, the tree, the status bar) does the same thing as its button.

/** Iyo's suggestion in Pair: waiting, or what you did with it. */
export type Sugg = 'open' | 'accepted' | 'rejected'
export type OutputTab = 'terminal' | 'changes' | 'problems' | 'tests' | 'preflight' | 'log'
export type Sheet = null | 'handback' | 'settings' | 'needs'
export type SettingsSection = 'appearance' | 'agents' | 'device' | 'shortcuts' | 'file'
export interface Reveal {
  path: string
  line: number
  /** changes on every request, so asking for the same line twice still scrolls to it */
  n: number
}

/** A coding agent that's set up and can take a role. */
export interface Agent {
  name: string
  /** the tool and model, or the command that starts it */
  via: string
  /** the agent's own tool (Claude Code, Codex…), when AVEL knows it */
  tool?: string
  /** the models its tool offers, and the one in use (agents.tune; the tool decides what it offers) */
  models?: string[]
  model?: string
  /** how hard it works: its tool's own setting, when it has one */
  effort?: 'normal' | 'high'
}

/** Who has which role: one driver, who may change files, and at most one advisor, who only reads and suggests. */
export interface Roles {
  driver: string
  advisor: string | null
}

export interface Preflight {
  state: 'idle' | 'running' | 'done'
  /** checks finished so far, in order */
  checks: Check[]
  /** whether the code has changed since this run (then it no longer counts for hand back) */
  stale: boolean
  passed: boolean
}

export interface DeskApi {
  /** the engine's session, followed live in the desktop app; 'off' in a browser, where the desk runs on demo data */
  live: Live
  mode: Mode
  setMode: (m: Mode) => void
  /** a state the demo is showing (lost lease, offline, …); undefined for the normal desk */
  demo?: DeskState
  setDemo: (d: DeskState | undefined) => void
  /** the practice mission: on this device only, nothing goes to a factory, and it ends without a receipt */
  practice: boolean
  sugg: Sugg
  setSugg: (s: Sugg) => void
  /** the locked test's fix is in the code */
  fixed: boolean
  tabs: string[]
  active: string
  openFile: (path: string, line?: number) => void
  setActive: (path: string) => void
  reveal: Reveal | null
  outputTab: OutputTab
  showOutput: (tab: OutputTab) => void
  setOutputTab: (tab: OutputTab) => void
  focus: boolean
  toggleFocus: () => void
  notice: string
  notify: (text: string) => void
  preflight: Preflight
  runPreflight: () => void
  sheet: Sheet
  settingsSection: SettingsSection
  openSheet: (s: Sheet, section?: SettingsSection) => void
  palette: null | 'commands' | 'files'
  openPalette: (kind: null | 'commands' | 'files') => void
  boundary: 'open' | 'kept' | 'allowed'
  setBoundary: (b: 'kept' | 'allowed') => void
  /** the agents set up on this device (demo: Iyo, Brennan, and any added in Settings until reload) */
  agents: Agent[]
  addAgent: (a: Agent) => void
  /** pick a model or effort for an agent; it takes effect from the next checkpoint */
  tuneAgent: (name: string, patch: Pick<Agent, 'model' | 'effort'>) => void
  /** the advisory holdouts (preflight.askAdvisory): questions left for this module's life, and the last answer */
  advisory: { left: number; state: 'idle' | 'running' | 'pass' | 'fail' }
  askAdvisory: () => void
  /** the fix is committed (git.commit) */
  committed: boolean
  /**
   * Whether the commit has reached the module branch. Each commit goes to the factory as it's made
   * (lease.syncCommit, with the fencing token), so a lost lease never strands committed work on this device.
   * `queued` while the factory can't be reached; it's sent when it can.
   */
  sync: 'none' | 'queued' | 'syncing' | 'synced'
  commit: (message: string) => void
  roles: Roles
  setRole: (role: keyof Roles, name: string | null) => void
  /** the thread open in the agent panel: an agent's name, or 'team' */
  thread: string
  /** opens a thread, and marks what it had unread as read */
  setThread: (t: string) => void
  /** what each thread has that you haven't read */
  unread: Record<string, number>
  /** the thread just opened, and how many of its last entries were new: where its "New" line goes */
  lastNew: { thread: string; n: number } | null
  /** what's half-typed in each thread's input, kept while another thread is open */
  drafts: Record<string, string>
  setDraft: (thread: string, text: string) => void
}

const Ctx = createContext<DeskApi | null>(null)

export function useDesk() {
  const api = useContext(Ctx)
  if (!api) throw new Error('useDesk outside the desk')
  return api
}

const FIRST_TABS = ['src/api/refunds/window.ts', 'src/api/refunds/index.ts', 'tests/refunds/window.spec.ts']

export function DeskProvider({
  mode,
  setMode,
  demo,
  setDemo,
  practice = false,
  showOutputPanel,
  children,
}: {
  mode: Mode
  setMode: (m: Mode) => void
  demo?: DeskState
  setDemo: (d: DeskState | undefined) => void
  practice?: boolean
  /** opens the output panel (it lives in the layout, remembered per device) */
  showOutputPanel: () => void
  children: React.ReactNode
}) {
  const live = useLiveSession()
  const [sugg, setSugg] = useState<Sugg>('open')
  const fixed = sugg === 'accepted'
  const [tabs, setTabs] = useState(FIRST_TABS)
  const [active, setActive] = useState(FIRST_TABS[0])
  const [reveal, setReveal] = useState<Reveal | null>(null)
  const [outputTab, setOutputTab] = useState<OutputTab>('terminal')
  const [focus, setFocus] = useState(false)
  const [notice, setNotice] = useState('')
  const [sheet, setSheet] = useState<Sheet>(null)
  const [settingsSection, setSettingsSection] = useState<SettingsSection>('appearance')
  const [palette, openPalette] = useState<null | 'commands' | 'files'>(null)
  const [boundary, setBoundary] = useState<'open' | 'kept' | 'allowed'>('open')
  const [agents, setAgents] = useState<Agent[]>(() =>
    M4.agents
      .filter((a) => a.role !== 'Set up')
      .map((a) => ({
        name: a.name,
        via: a.via,
        tool: 'tool' in a ? a.tool : undefined,
        models: 'models' in a ? a.models : undefined,
        model: 'models' in a ? a.models?.[0] : undefined,
        effort: 'normal' as const,
      })),
  )
  const [roles, setRoles] = useState<Roles>({ driver: 'Iyo', advisor: 'Brennan' })
  // the driver's thread opens first
  const [thread, setThreadRaw] = useState('Iyo')
  // demo: Brennan's review note and Axis's answer haven't been read
  const [unread, setUnread] = useState<Record<string, number>>({ Brennan: 1, Axis: 2 })
  const [lastNew, setLastNew] = useState<DeskApi['lastNew']>(null)
  const [drafts, setDrafts] = useState<Record<string, string>>({})
  const setDraft = useCallback(
    (t: string, text: string) => setDrafts((d) => (d[t] === text ? d : { ...d, [t]: text })),
    [],
  )
  const setThread = useCallback(
    (t: string) => {
      setLastNew(unread[t] ? { thread: t, n: unread[t] } : null)
      if (unread[t]) setUnread((u) => ({ ...u, [t]: 0 }))
      setThreadRaw(t)
    },
    [unread],
  )
  const [committed, setCommitted] = useState(false)
  const [syncState, setSync] = useState<DeskApi['sync']>('none')
  const [advisory, setAdvisory] = useState<DeskApi['advisory']>({ left: M4.holdouts.budget, state: 'idle' })
  const [pf, setPf] = useState<{ state: Preflight['state']; checks: Check[]; ranFixed: boolean }>({
    state: 'idle',
    checks: [],
    ranFixed: false,
  })

  const noticeTimer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const notify = useCallback((text: string) => {
    setNotice(text)
    clearTimeout(noticeTimer.current)
    noticeTimer.current = setTimeout(() => setNotice(''), 5000)
  }, [])

  const openFile = useCallback((path: string, line?: number) => {
    setTabs((t) => (t.includes(path) ? t : [...t, path]))
    setActive(path)
    if (line) setReveal((r) => ({ path, line, n: (r?.n ?? 0) + 1 }))
  }, [])

  const showOutput = useCallback(
    (tab: OutputTab) => {
      setOutputTab(tab)
      showOutputPanel()
    },
    [showOutputPanel],
  )

  // Pre-flight runs its checks one after another, so you can watch where it gets to.
  const timers = useRef<ReturnType<typeof setTimeout>[]>([])
  // The demo state, read when pre-flight starts (a click can clear it and run again in one go).
  const demoNow = useRef(demo)
  useEffect(() => {
    demoNow.current = demo
  }, [demo])
  const runPreflight = useCallback(() => {
    // The runner can't start (demo: preflight-error): show why, and don't claim a run that isn't happening.
    if (demoNow.current === 'preflight-error') {
      showOutput('preflight')
      return
    }
    timers.current.forEach(clearTimeout)
    const all = preflightChecks(fixed)
    setPf({ state: 'running', checks: [], ranFixed: fixed })
    showOutput('preflight')
    timers.current = all.map((_, i) =>
      setTimeout(
        () =>
          setPf((p) => ({
            ...p,
            checks: all.slice(0, i + 1),
            state: i === all.length - 1 ? 'done' : 'running',
          })),
        350 * (i + 1),
      ),
    )
  }, [fixed, showOutput])
  useEffect(() => () => timers.current.forEach(clearTimeout), [])

  const preflight: Preflight = {
    state: pf.state,
    checks: pf.checks,
    stale: pf.state === 'done' && pf.ranFixed !== fixed,
    passed: pf.state === 'done' && pf.ranFixed === fixed && passed(pf.checks),
  }

  const api: DeskApi = {
    live,
    mode,
    setMode,
    demo,
    setDemo,
    practice,
    sugg,
    setSugg,
    fixed,
    tabs,
    active,
    openFile,
    setActive,
    reveal,
    outputTab,
    showOutput,
    setOutputTab,
    focus,
    toggleFocus: () => setFocus((f) => !f),
    notice,
    notify,
    preflight,
    runPreflight,
    sheet,
    settingsSection,
    openSheet: (s, section) => {
      if (section) setSettingsSection(section)
      setSheet(s)
    },
    palette,
    openPalette,
    boundary,
    setBoundary,
    agents,
    addAgent: (a) => setAgents((list) => [...list.filter((x) => x.name !== a.name), a]),
    tuneAgent: (name, patch) =>
      setAgents((list) =>
        list.map((a) => {
          if (a.name !== name) return a
          const next = { ...a, ...patch }
          return next.tool && next.model ? { ...next, via: `${next.tool} · ${next.model}` } : next
        }),
      ),
    advisory,
    askAdvisory: () => {
      if (advisory.left < 1 || advisory.state === 'running') return
      setAdvisory((a) => ({ left: a.left - 1, state: 'running' }))
      // Pass or fail for the whole advisory set, nothing more. The deciding set is never asked about.
      setTimeout(() => setAdvisory((a) => ({ ...a, state: fixed ? 'pass' : 'fail' })), 1400)
    },
    committed: committed && fixed,
    sync: committed && fixed ? syncState : 'none',
    commit: (message) => {
      setCommitted(true)
      if (demo === 'offline') {
        setSync('queued')
        notify(`Committed 3f2c91e: ${message}. It goes to the module branch when the factory is back.`)
        return
      }
      setSync('syncing')
      setTimeout(() => setSync('synced'), 900)
      notify(`Committed 3f2c91e: ${message}. Sending it to the module branch.`)
    },
    roles,
    setRole: (role, name) => {
      if (role === 'driver' && name) setThread(name) // the new driver's thread is the one to talk in
      setRoles((r) => {
        if (role === 'driver' && name) return { driver: name, advisor: r.advisor === name ? r.driver : r.advisor }
        if (role === 'advisor') return { ...r, advisor: name === r.driver ? null : name }
        return r
      })
    },
    thread,
    setThread,
    unread,
    lastNew,
    drafts,
    setDraft,
  }
  return <Ctx.Provider value={api}>{children}</Ctx.Provider>
}
