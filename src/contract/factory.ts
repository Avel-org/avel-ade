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

/**
 * PROPOSED (Dec 20), not yet agreed with the factory: the `packages` module is Phase 5 and has no shape of its own yet.
 * A dispatch package, as the ADE would receive it: what the factory sent one module's team, and exactly what each agent
 * was given, so a run can be explained later from the package alone. Hidden tests appear as counts only, as in the
 * work order.
 */
export interface DispatchPackage {
  dispatchId: string
  moduleId: string
  workOrderVersion: number
  libraryRelease: string
  rulesVersion: number
  /** the job, in the plan's words */
  brief: string
  /** the package's fingerprint: what it was, exactly */
  sha256: string
  receivedAt: string
  team: DispatchSeat[]
}

/** One agent on a dispatch: who it is, what it may do, and what it was given. One driver per package writes. */
export interface DispatchSeat {
  agent: string
  tool: string
  model: string
  role: 'driver' | 'reviewer' | 'researcher'
  /** may change the module's owned files: only the driver */
  writes: boolean
  /** this agent's part of the job */
  brief: string
  budgetUsd: number
}
