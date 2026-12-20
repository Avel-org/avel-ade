// Demo data for the screens before the desk: signing in, picking a module, setting up its workspace, adding an agent.
// Every name and number is made up.

export type ModuleState = 'yours' | 'open' | 'taken' | 'handed-back'

export interface ModuleCard {
  id: string
  name: string
  state: ModuleState
  /** one line under the name: who has it, or what came of it */
  note: string
  /** set when something in it waits on you */
  needsYou?: string
  /** locked acceptance tests passing, of all of them */
  tests: { pass: number; total: number }
  /** who is on it now: a person's initials, an agent's name */
  people: { initials?: string; agent?: string; name: string }[]
  /** when it last changed, as the person would say it, and in full (for the tooltip and `<time dateTime>`) */
  updated: string
  updatedAt: string
  /** seconds left on your lease, when the module is yours */
  leaseSeconds?: number
}

export interface Mission {
  id: string
  name: string
  client: string
  modules: ModuleCard[]
}

export const DEVICE = {
  code: 'QK7M-4TZR',
  url: 'factory.avel.example/device',
  name: 'This PC',
  expiresMinutes: 15,
}

export const MISSIONS: Mission[] = [
  {
    id: 'm-booking',
    name: 'Northwind booking',
    client: 'Northwind Travel (demo)',
    modules: [
      {
        id: 'M4',
        name: 'Refunds',
        state: 'yours',
        note: 'You drive, with Iyo',
        leaseSeconds: 41 * 60,
        needsYou: 'Iyo’s suggestion in window.ts',
        tests: { pass: 2, total: 3 },
        people: [
          { initials: 'OP', name: 'You' },
          { agent: 'Iyo', name: 'Iyo' },
        ],
        updated: '10:14',
        updatedAt: '2026-12-17T10:14',
      },
      {
        id: 'M5',
        name: 'Refund emails',
        state: 'open',
        note: 'Ready to take · 4 locked tests · 3 hidden',
        tests: { pass: 0, total: 4 },
        people: [],
        updated: 'Dec 15',
        updatedAt: '2026-12-15T16:40',
      },
      {
        id: 'M3',
        name: 'Pricing',
        state: 'taken',
        note: 'Dana, on another device',
        tests: { pass: 5, total: 6 },
        people: [{ initials: 'DA', name: 'Dana' }],
        updated: '2 h ago',
        updatedAt: '2026-12-17T14:02',
      },
      {
        id: 'M2',
        name: 'Booking API',
        state: 'handed-back',
        note: 'Receipt CHECKED',
        tests: { pass: 6, total: 6 },
        people: [
          { initials: 'OP', name: 'You' },
          { agent: 'Brennan', name: 'Brennan' },
        ],
        updated: 'Dec 12',
        updatedAt: '2026-12-12T11:25',
      },
      {
        id: 'M1',
        name: 'Sign-in',
        state: 'handed-back',
        note: 'Receipt CHECKED',
        tests: { pass: 4, total: 4 },
        people: [{ initials: 'OP', name: 'You' }],
        updated: 'Dec 9',
        updatedAt: '2026-12-09T09:50',
      },
    ],
  },
]

/** What the factory says about a module before you take it: its branch, owned and protected files, and its tests. */
export const MODULE_BRIEF: Record<
  string,
  { branch: string; owned: string; protected: string[]; repo: string; locked: number; hidden: number }
> = {
  M4: {
    branch: 'm4-refunds',
    owned: 'src/api/refunds/**',
    protected: ['tests/**', 'vitest.config.ts', '.github/workflows/**'],
    repo: 'northwind/booking',
    locked: 3,
    hidden: 6,
  },
  M5: {
    branch: 'm5-refund-emails',
    owned: 'src/api/email/**',
    protected: ['tests/**', 'vitest.config.ts', '.github/workflows/**'],
    repo: 'northwind/booking',
    locked: 4,
    hidden: 3,
  },
}

/**
 * What the agent scan finds on first run (agents.detect): each known tool, whether it's installed, and its version.
 * The engine only asks the program for its version (`claude --version`); it never opens a tool's sign-in files.
 */
export const DETECTED: { tool: string; command: string; version?: string }[] = [
  { tool: 'Claude Code', command: 'claude', version: '2.4.1' },
  { tool: 'Codex', command: 'codex', version: '0.81.0' },
  { tool: 'Gemini CLI', command: 'gemini' },
  { tool: 'OpenCode', command: 'opencode' },
  { tool: 'Qwen Code', command: 'qwen', version: '1.2.0' },
]

/** Ways the ADE can talk to a coding agent. */
export const HARNESSES = [
  { id: 'acp', label: 'Agent Client Protocol (ACP)', hint: 'Most agents. AVEL starts it and talks over stdio.' },
  { id: 'stream-json', label: 'Streaming JSON', hint: 'Agents that print one JSON event per line.' },
] as const

export type Harness = (typeof HARNESSES)[number]['id']

/** Ready-made starting points for agents the person can set up. */
export const AGENT_PRESETS: Record<string, { name: string; harness: Harness; command: string }> = {
  'Gemini CLI': { name: 'Gemini CLI', harness: 'acp', command: 'gemini --experimental-acp' },
  'Any ACP agent': { name: '', harness: 'acp', command: '' },
}

/** Devices signed in to this account. The engine lists them from the factory (auth.devices). */
export const DEVICES = [
  { id: 'dev-1', name: 'This PC', detail: 'Windows 11 · signed in Dec 17, 09:12', current: true, lastSeen: 'now' },
  { id: 'dev-2', name: 'Work laptop', detail: 'Windows 11 · signed in Nov 30', current: false, lastSeen: '2 days ago' },
  { id: 'dev-3', name: 'Phone', detail: 'Approvals only · signed in Oct 4', current: false, lastSeen: '5 hours ago' },
]

/** Receipts for modules handed back before, as the factory issued them. */
export const PAST_RECEIPTS: Record<
  string,
  {
    id: string
    module: string
    commit: string
    lockedTests: string
    hiddenTests: string
    createdAt: string
    session: string
  }
> = {
  M2: {
    id: 'rcpt-m2-0004',
    module: 'M2 Booking API',
    commit: 'c41e0aa',
    lockedTests: '6/6',
    hiddenTests: '5/5',
    createdAt: '2026-12-12T16:40Z',
    session: 'You and Brennan · 3 sessions · 2,914 log events',
  },
  M1: {
    id: 'rcpt-m1-0002',
    module: 'M1 Sign-in',
    commit: '7d2b913',
    lockedTests: '4/4',
    hiddenTests: '3/3',
    createdAt: '2026-12-09T11:05Z',
    session: 'You · 1 session · 812 log events',
  },
}
