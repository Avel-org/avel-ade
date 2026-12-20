import type { FactoryModule, Operation } from './factory'

// Which part of the ADE depends on which part of the factory, what it calls, and what has to match. src/alignment.test.ts
// reads this map: every feature folder must be in it (or say why it's local), every important factory module must
// have an ADE counterpart, and every operation in the contract must be used by someone. Change it in the same pull
// request as the code it describes.

export interface Alignment {
  /** the folder in src/features */
  ade: string
  factory: FactoryModule[]
  uses: Operation[]
  /** what must stay the same on both sides */
  matches: string
}

export const ALIGNMENT: Alignment[] = [
  {
    ade: 'start',
    factory: ['plan', 'factory', 'platform'],
    uses: ['deviceLogin', 'modulesForMe'],
    matches: 'Missions and modules with their states; device sign-in; the words for asks and scenarios',
  },
  {
    ade: 'lease',
    factory: ['factory'],
    uses: ['takeLease', 'heartbeat', 'setMode', 'requestLease', 'syncCommits', 'myEvents'],
    matches: 'Take, heartbeat, mode, hand back; a lost lease keeps its branch; each commit syncs to the module branch',
  },
  {
    ade: 'editor',
    factory: ['rules', 'gate'],
    uses: ['workOrder', 'lockedTests', 'advisoryQuestion'],
    matches: 'Owned and protected paths and the rules version are the ones Gate 3 uses; hidden tests as counts only',
  },
  {
    ade: 'agent',
    factory: ['knowledge', 'roster', 'factory', 'evals', 'events'],
    uses: ['decisions'],
    matches:
      "The pinned library release; facts the factory confirmed in, proposed lessons out; one event format for both logs; a module's team is its dispatches (roles and roster from the factory; the roster's shape proposed)",
  },
  {
    ade: 'handback',
    factory: ['integrator', 'gate', 'audit'],
    uses: ['handBack', 'receipt', 'receiptKeys'],
    matches: 'The bundle (with the handover note) and the receipt; only the factory signs',
  },
  {
    ade: 'settings',
    factory: ['platform', 'metering'],
    uses: ['devices'],
    matches: 'One account and its devices; one spend cap',
  },
  {
    ade: 'desk',
    factory: ['events'],
    uses: ['myEvents'],
    matches: 'Desk-wide states come from the factory’s events: lease lost, decision raised, receipt issued',
  },
]

/** Feature folders with nothing to align, and why. */
export const LOCAL_ONLY: Record<string, string> = {
  themes: 'How the ADE looks; the factory has no say',
  glass: 'A look on this device only',
}

/** The factory modules that must always have an ADE counterpart. The rest the ADE never touches directly. */
export const IMPORTANT: FactoryModule[] = [
  'platform',
  'plan',
  'factory',
  'rules',
  'gate',
  'integrator',
  'events',
  'knowledge',
  'metering',
]
