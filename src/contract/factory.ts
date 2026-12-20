// What the ADE needs from the factory, written once. The factory's own contract package (`@avel/contract`) replaces
// this file when it's published: until then, every shape the ADE shares with the factory is typed here and nowhere
// else, and the demo data is checked against it (`satisfies`). The operations follow docs/factory-alignment.md §6;
// route and error names stay the factory's to choose.

/** The factory contract this ADE was built against. Sent on every call as `X-Contract-Version`. */
export const FACTORY_CONTRACT = '2.0.0'

/** The factory's modules (contract 2.0.0), as its developer overview lists them. */
export const FACTORY_MODULES = [
  'platform',
  'events',
  'audit',
  'cli',
  'onboarding',
  'plan',
  'factory',
  'roster',
  'packages',
  'integrator',
  'harness',
  'runner',
  'gate',
  'compute',
  'metering',
  'delivery',
  'knowledge',
  'evals',
  'rules',
] as const
export type FactoryModule = (typeof FACTORY_MODULES)[number]

/** The operations the ADE calls (factory-alignment.md §6), each with the engine call that uses it. */
export const OPERATIONS = {
  deviceLogin: 'auth.startDeviceLogin',
  devices: 'auth.devices',
  modulesForMe: 'module.list',
  workOrder: 'module.open',
  lockedTests: 'module.open',
  takeLease: 'module.open',
  heartbeat: 'lease.heartbeat',
  setMode: 'lease.setMode',
  requestLease: 'lease.request',
  advisoryQuestion: 'preflight.askAdvisory',
  syncCommits: 'lease.syncCommit',
  decisions: 'decision.answer',
  handBack: 'handback.confirm',
  receipt: 'receipt.get',
  receiptKeys: 'receipt.check',
  myEvents: 'session.subscribe',
} as const
export type Operation = keyof typeof OPERATIONS

/**
 * How the module is worked: always one agent and you. Pair: the agent suggests, you decide each change. Agent drives:
 * the agent works the plan, you answer its decisions. (Solo, you alone at the keys, was removed on Dec 19: typing
 * code by hand isn't the standard this product is built for.)
 */
export type LeaseMode = 'pair' | 'agent'

/**
 * A module's work order. One list of owned and protected paths, shared with Gate 3 (R3), and the versions of the
 * library and the rules the module runs on, so the ADE's local checks and agents use exactly what the gates use.
 */
export interface WorkOrder {
  moduleId: string
  branch: string
  baseCommit: string
  /** goes on the hand-back bundle: Gate 3 checks against the same version */
  version: number
  owned: string[]
  protected: string[]
  /** hidden tests: counts only, never content. The deciding set runs only at Gate 5; the advisory set answers pass or
   * fail for the whole set, within its budget for the module's life (R1) */
  holdouts: { deciding: number; advisory: number; advisoryBudget: number }
  spendBudgetUsd: number
  /** the library release (skills, templates, design systems) pinned for this module */
  libraryRelease: string
  /** the rules version pinned for this module: the ADE's pre-flight runs the same rules as Gate 3 */
  rulesVersion: number
}

/** One line of the handover note: a claim, never evidence. `by` is the agent's name, or null for the person. */
interface HandoverLine {
  text: string
  by: string | null
}

/** The hand-back bundle (factory-alignment.md §7), the parts the ADE fills. The factory reruns everything. */
export interface HandBackBundle {
  bundleFormat: 1
  moduleId: string
  leaseId: string
  workOrderVersion: number
  libraryRelease: string
  rulesVersion: number
  commit: string
  parent: string
  diffSha256: string
  log: { logFormat: number; sessionIds: string[]; headHash: string; eventCount: number }
  drivenBy: { person: string; agent: string | null; mode: LeaseMode }
  preflight: { runs: number; lastPassedTreeHash: string | null }
  boundary: { writesRefused: number; readsOpened: number; readsKept: number }
  /** the four approval kinds, counted from the log */
  approvals: { suggestionsAccepted: number; decisionsAnswered: number; readsOpened: number; reviewsRequested: number }
  advisoryQuestionsUsed: number
  handoverNote: { checked: HandoverLine[]; notChecked: HandoverLine[] }
}

// ---------------------------------------------------------------- agents and roles
// The factory names the roles and keeps the roster; the ADE only reads them. Adding a role or an agent is a change to
// these lists and the roster's data, never to a screen: every screen reads a role's words and access from here.

/** `dispatches.role` (contract 2.0.0, value-lists.ts): every job an agent can be dispatched to do. */
export const DISPATCH_ROLES = [
  'build',
  'test-unit',
  'test-e2e',
  'review-spec',
  'review-security',
  'red-team',
  'ui-contract',
  'review-frontend',
  'review-a11y-perf',
  'api-contract',
  'review-backend',
  'holdout',
] as const
export type DispatchRole = (typeof DISPATCH_ROLES)[number]

/** Each role in plain words, as the factory writes them (plain-templates.ts, `roleWords`). */
export const ROLE_WORDS = {
  build: 'Builds it',
  'test-unit': 'Writes the tests',
  'test-e2e': 'Writes the end-to-end tests',
  'review-spec': 'Checks it against the plan',
  'review-security': 'Checks its security',
  'red-team': 'Tries to break it',
  'ui-contract': 'Writes the screen contract',
  'review-frontend': 'Reviews the screens',
  'review-a11y-perf': 'Checks access and speed',
  'api-contract': 'Writes the API contract',
  'review-backend': 'Reviews the server side',
  holdout: 'Writes the hidden tests',
} as const satisfies Record<DispatchRole, string>

/**
 * What a role may do to the module's files on this device: only `build` writes. Everyone else reads (a test writer's
 * tests arrive locked; the holdout writer never runs on a builder's device at all).
 */
export const writesModule = (role: DispatchRole) => role === 'build'

/** `dispatches.state` (contract 2.0.0). */
export const DISPATCH_STATES = [
  'pending',
  'ready',
  'starting',
  'running',
  'reporting',
  'waiting_dependency',
  'blocked_on_you',
  'succeeded',
  'failed',
  'parked',
  'cancelled',
] as const
export type DispatchState = (typeof DISPATCH_STATES)[number]

/**
 * One agent dispatched to one module: the factory's `DispatchDto` (routes 49 to 51), the fields the ADE reads. A
 * module's team is its dispatches; there is no separate team or package object.
 */
export interface Dispatch {
  id: string
  missionId: string
  moduleRunId: string | null
  /** the roster agent's name */
  agent: string
  role: DispatchRole
  state: DispatchState
  /** which round of the module's work it belongs to */
  wave: number
  pass: number
  /** the commit it finished on, once it has */
  resultCommit: string | null
  /** in plain words: what the job is for, the role ("Writes the tests") and its step */
  plain: { summary: string; role: string; step: string }
}

/** `task_docs`: exactly what one dispatched agent was given, with its fingerprint. */
export interface TaskDoc {
  dispatchId: string
  version: number
  body: string
  hash: string
}

/**
 * PROPOSED (Dec 20): one agent on the factory's roster. The roster lives in the factory repo, and the contract's
 * `RosterDto` is still a placeholder (routes 47 and 48), so this shape is the ADE's reading of the roster table until
 * the factory types it. Missions pin a `rosterVersion`.
 */
export interface RosterAgent {
  name: string
  /** the roster's group */
  team: 'factory' | 'frontend' | 'backend' | 'reviewers' | 'testing'
  /** leads its team (and reviews its modules) */
  lead?: boolean
  /** its job, in the roster's words */
  does: string
  model: string
  effort?: 'high' | 'medium'
  /** the dispatch roles it can take; empty for an agent that works outside dispatches (planning) */
  roles: DispatchRole[]
  /** reviewers never write, even when their role would let them */
  readOnly?: boolean
}

export interface Roster {
  version: string
  agents: RosterAgent[]
}
