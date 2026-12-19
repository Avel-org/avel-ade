// Demo data: one module of an invented project, M4 Refunds of "Northwind booking". Every name and number is made up.
import type { Character } from '@/components/brand/character'
import type { HandBackBundle, LeaseMode, WorkOrder } from '@/contract/factory'

export type Mode = LeaseMode

// M4's work order, in the factory's shape (src/contract/factory.ts): the desk reads its lists and pins from here.
const WORK_ORDER = {
  moduleId: 'M4',
  branch: 'm4-refunds',
  baseCommit: '9b1d04a',
  version: 3,
  owned: ['src/api/refunds/**'],
  protected: ['tests/**', 'vitest.config.ts', '.github/workflows/**'],
  holdouts: { deciding: 6, advisory: 8, advisoryBudget: 2 },
  spendBudgetUsd: 10,
  libraryRelease: '2026.12.1',
  rulesVersion: 7,
} satisfies WorkOrder

// What hand back sends, in the factory's shape, except the two parts the person shapes at hand back: who drove, and
// the handover note. Built from the log by the engine; typed here so the demo can't drift from the contract.
const HAND_BACK = {
  bundleFormat: 1,
  moduleId: 'M4',
  leaseId: 'lease-m4-0007',
  workOrderVersion: WORK_ORDER.version,
  libraryRelease: WORK_ORDER.libraryRelease,
  rulesVersion: WORK_ORDER.rulesVersion,
  commit: '3f2c91e',
  parent: '9b1d04a',
  diffSha256: '5e0c7a91d2f84b6e3a17c09d4f2b8e61a7c3d5f90b4e2a18c6d7f3e5b9a0c412',
  log: { logFormat: 1, sessionIds: ['s-m4-01', 's-m4-02'], headHash: 'a91f…3c2e', eventCount: 1284 },
  preflight: { runs: 4, lastPassedTreeHash: null },
  boundary: { writesRefused: 1, readsOpened: 0, readsKept: 0 },
  approvals: { suggestionsAccepted: 1, decisionsAnswered: 1, readsOpened: 0, reviewsRequested: 0 },
  advisoryQuestionsUsed: 0,
} satisfies Omit<HandBackBundle, 'drivenBy' | 'handoverNote'>

export interface TermLine {
  text: string
  tone: 'cmd' | 'ok' | 'bad' | 'dim'
  link?: string
}

export interface TreeNode {
  name: string
  open?: boolean
  mark?: string
  children?: TreeNode[]
}

export const MODES: { id: Mode; label: string }[] = [
  { id: 'solo', label: 'Solo' },
  { id: 'pair', label: 'Pair' },
  { id: 'agent', label: 'Agent drives' },
]

/** The tool an agent persona runs in (Claude Code, Codex…), if AVEL knows it. */
// The demo agents' own characters (with the engine: each agent profile's `character`). Any other agent gets one
// picked from its name.
export const CHARACTERS: Record<string, Character> = {
  Iyo: { body: 'capsule', eyes: 'dots', top: 'antenna', colour: 1 },
  Brennan: { body: 'key', eyes: 'visor', top: 'ears', colour: 4 },
}

export const toolOf = (name?: string): string | undefined => {
  const a = M4.agents.find((x) => x.name === name)
  return a && 'tool' in a ? a.tool : undefined
}

export const M4 = {
  project: 'Northwind booking',
  module: 'M4 Refunds',
  branch: WORK_ORDER.branch,
  // The work order's limits, one list shared with Gate 3 (CR-80): files the module may change, and protected files
  // nobody on the device may change, even inside the owned files. Its version goes on the hand-back bundle, so the
  // factory checks the commit against the same list the ADE enforced.
  workOrder: WORK_ORDER,
  owned: WORK_ORDER.owned.join(', '),
  protected: WORK_ORDER.protected,
  budget: WORK_ORDER.spendBudgetUsd,
  spend: { solo: 0.12, pair: 1.84, agent: 3.1 } satisfies Record<Mode, number>,
  leaseMinutes: 41,
  // Holdouts: hidden tests only the factory runs. The deciding set runs only at Gate 5 and is never asked about. A
  // separate advisory set can be asked about, pass or fail for the whole set, a few times over the module's life: the
  // budget is set by the factory, below log2 of the advisory set's size, so no single failing test can be found.
  holdouts: { ...WORK_ORDER.holdouts, budget: WORK_ORDER.holdouts.advisoryBudget },
  tests: [
    { name: 'given a booking inside 24h, when refunded, then the full amount returns', pass: true },
    { name: 'given a refund 24h + 1 min after booking, then it is refused', pass: false },
    { name: 'given a refund, then the client gets an email within 1 minute', pass: true },
  ],
  sessions: [
    { name: 'M4 Refunds', state: 'Iyo', live: true },
    { name: 'M2 Booking API', state: 'handed back', live: false },
    { name: 'M1 Sign-in', state: 'handed back', live: false },
  ],
  agents: [
    // tool and models: what the agent's own tool offers (over ACP, its session config options); the ADE only asks it
    {
      name: 'Iyo',
      via: 'Claude Code · Sonnet 5.5',
      role: 'Driver',
      tool: 'Claude Code',
      models: ['Sonnet 5.5', 'Opus 5.5', 'Haiku 5.5'],
    },
    { name: 'Brennan', via: 'Codex · GPT-5.6', role: 'Advisor', tool: 'Codex', models: ['GPT-5.6', 'GPT-5.6 mini'] },
    { name: 'Gemini CLI', via: 'Not set up', role: 'Set up' },
    { name: 'Any ACP agent', via: 'Add by command', role: 'Set up' },
  ],
  tree: [
    {
      name: 'src',
      children: [
        {
          name: 'api',
          children: [
            { name: 'bookings', children: [{ name: 'types.ts' }] },
            { name: 'email', children: [{ name: 'send.ts' }] },
            {
              name: 'refunds',
              open: true,
              children: [{ name: 'index.ts' }, { name: 'routes.ts' }, { name: 'window.ts', mark: 'M' }],
            },
          ],
        },
      ],
    },
    { name: 'tests', children: [{ name: 'refunds', children: [{ name: 'window.spec.ts' }] }] },
  ] as TreeNode[],
  tabs: [
    { name: 'window.ts', path: 'src/api/refunds/window.ts', mark: 'M' },
    { name: 'index.ts', path: 'src/api/refunds/index.ts' },
    { name: 'window.spec.ts', path: 'tests/refunds/window.spec.ts', locked: true },
  ],
  run: 'pnpm test refunds',
  recovered: { at: '10:12', took: '9 s' },
  steps: [
    { verb: 'Read', what: 'window.ts', note: '22 lines' },
    { verb: 'Read', what: 'run 3', note: 'server UTC 05:01' },
    { verb: 'Ran', what: 'pnpm test refunds', note: '2 passed · 1 failed' },
    { verb: 'Edited', what: 'window.ts', note: 'waiting for you', diff: '+2 −2' },
  ],
  boundary: { file: 'src/payments/stripe.ts', at: '10:13', why: 'It wanted to read how the refund fee is charged.' },
  prompts: ['Why did run 3 fail?', 'Explain the 2-line fix', 'Add a test for 23:59 in Chicago'],
  logEvents: 1284,
  // The session's log, newest first. Every screen is rebuilt from it; hand back sends it whole.
  log: [
    { seq: 1284, at: '10:14:02', kind: 'You', text: 'Asked: why does 24h + 1 min still get refunded?' },
    {
      seq: 1283,
      at: '10:13:40',
      kind: 'Network',
      text: 'Connection to the model dropped for 28 s. Nothing was sent twice.',
    },
    {
      seq: 1250,
      at: '10:13:05',
      kind: 'Refused',
      text: 'Tried to edit src/payments/stripe.ts: outside src/api/refunds/**',
    },
    { seq: 1209, at: '10:12:31', kind: 'Tool', text: 'pnpm test refunds: 2 passed, 1 failed' },
    {
      seq: 1207,
      at: '10:12:16',
      kind: 'Resumed',
      text: 'Resumed by itself from event 1,206. Told the agent its test run was cut off.',
    },
    {
      seq: 1206,
      at: '10:12:07',
      kind: 'Stopped',
      text: 'The agent stopped unexpectedly (exit 137) during pnpm test refunds',
    },
    { seq: 1204, at: '10:12:03', kind: 'Edit', text: 'Suggested window.ts +2 −2, waiting for you' },
  ],
  logHead: 'a91f…3c2e',
  handBack: HAND_BACK,
  // The driver's handover note: what it checked on this device and what it didn't. Claims, not proof: they travel with
  // the bundle so the factory's reviewers and test writers know where to look.
  handover: {
    checked: [
      'Reproduced run 3’s failure: a refund at 23:01 in Chicago',
      'Read every caller of canRefund: only the refund route uses it',
      'Typecheck and lint are clean',
    ],
    notChecked: [
      'Bookings that span a daylight-saving change',
      'Refunds asked for in a time zone other than the booking’s',
      'What the refund screen says once the window has closed',
    ],
  },
  // Agent drives: the run's plan. Checkpoint 3 stops for a decision only you can make.
  plan: [
    { label: 'Read the failing test and the refund window', note: 'window.spec.ts:12' },
    { label: 'Reproduce it: a refund at 23:01 in Chicago', note: 'fails as in run 3' },
    { label: 'Choose how to compare times', note: 'needs a decision' },
    { label: 'Fix canRefund and run the locked tests', note: '3 locked tests' },
  ],
  decision: {
    at: 3,
    title: 'Iyo wants to add a dependency: date-fns 4.1',
    why: 'To compare times across zones. The built-in Date can do it with getTime(), with no new dependency.',
    risky: 'Allow it',
    safe: 'Use the built-in Date',
  },
  // The advisor's review of the driver's 2-line fix. "Checked" means Brennan ran something; "Read" means he only read.
  review: {
    verdict: 'Agrees with the fix',
    notes: [
      {
        kind: 'Checked',
        text: 'Comparing getTime() removes the time-zone gap. The 3 locked tests pass on a copy with the fix.',
      },
      { kind: 'Suggests', text: 'Add a test for 23:59 in Chicago, the last minute before the date changes in UTC.' },
      { kind: 'Read', text: 'refundCutoff changes a copy of the date, not the booking. Fine as it is.' },
    ],
  },
  terminal: [
    { text: '$ pnpm test refunds --watch', tone: 'cmd' },
    { text: '✓ given a booking inside 24h, when refunded, then the full amount returns', tone: 'ok' },
    { text: '✗ given a refund 24h + 1 min after booking, then it is refused', tone: 'bad' },
    { text: '✓ given a refund, then the client gets an email within 1 minute', tone: 'ok' },
    { text: '  expected: refused · received: refunded', tone: 'bad' },
    { text: '  server UTC 05:01, client CT 23:01 (previous day)  at ', tone: 'bad', link: 'window.spec.ts:12' },
    { text: '2 passed, 1 failed · watching for changes', tone: 'dim' },
  ] as TermLine[],
}
