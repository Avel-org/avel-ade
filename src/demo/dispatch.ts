// Demo data: one dispatch package for M4 Refunds and the thread its team writes. Every name and number is made up.
// The package's shape is a proposal (DispatchPackage in src/contract/factory.ts), not yet agreed with the factory.
import type { DispatchPackage } from '@/contract/factory'

import { M4 } from './m4'

export const DISPATCH = {
  dispatchId: 'dispatch-m4-07',
  moduleId: 'M4',
  workOrderVersion: M4.workOrder.version,
  libraryRelease: M4.workOrder.libraryRelease,
  rulesVersion: M4.workOrder.rulesVersion,
  brief: 'Refuse refunds asked for more than 24 hours after booking, in every time zone.',
  sha256: '5e0c7a91d2f84b6e3a17c09d4f2b8e61a7c3d5f90b4e2a18c6d7f3e5b9a0c412',
  receivedAt: '10:02',
  team: [
    {
      agent: 'Iyo',
      tool: 'Claude Code',
      model: 'Sonnet 5.5',
      role: 'driver',
      writes: true,
      brief: 'Fix canRefund so the 3 locked tests pass. Change only src/api/refunds/**.',
      budgetUsd: 6,
    },
    {
      agent: 'Brennan',
      tool: 'Codex',
      model: 'GPT-5.6',
      role: 'reviewer',
      writes: false,
      brief: 'Review each change Iyo suggests before it reaches you. Read and run, never write.',
      budgetUsd: 3,
    },
    {
      agent: 'Sable',
      tool: 'Gemini CLI',
      model: 'Gemini 3 Pro',
      role: 'researcher',
      writes: false,
      brief: 'Answer questions about the rest of the code base when Iyo asks. Read only.',
      budgetUsd: 1,
    },
  ],
} satisfies DispatchPackage

/** What each agent on the team is doing now. */
export type SeatState = 'working' | 'waiting' | 'idle' | 'done'

/**
 * The thread, oldest first. `lane` is the rail it sits on: 0 is the driver's line, a helper's work branches off to
 * lane 1 and joins back with one line. `you` is the person; `factory` is the package arriving.
 */
export type ThreadItem =
  | { id: string; at: string; kind: 'package' }
  /** `to`: the agent you wrote to (the driver unless said) */
  | { id: string; at: string; kind: 'you'; text: string; to: string; sent?: boolean }
  | { id: string; at: string; kind: 'say'; by: string; lane: number; text: string; detail?: string[] }
  | { id: string; at: string; kind: 'fork'; by: string; from: string; lane: number; text: string; branch: string }
  | { id: string; at: string; kind: 'join'; by: string; lane: number; text: string; branch: string }
  | { id: string; at: string; kind: 'live'; by: string; lane: number; text: string }
  | { id: string; at: string; kind: 'waiting'; by: string; lane: number; text: string; file: string; diff: string }
  /**
   * An entry drawn from the desk's own state where it falls in the story (the test run, a blocked write, the review,
   * pre-flight, the plan). `also`: the other threads it belongs in (the review of the driver's change is in its thread).
   */
  | { id: string; at: string; kind: 'slot'; slot: Slot; by: string; lane: number; also?: string[] }

export type Slot = 'test-run' | 'boundary' | 'review' | 'preflight' | 'recovering' | 'plan'

export const THREAD: ThreadItem[] = [
  { id: 'p', at: '10:02', kind: 'package' },
  { id: 'y1', at: '10:03', kind: 'you', text: 'Why does 24h + 1 min still get refunded?', to: 'Iyo' },
  {
    id: 'i1',
    at: '10:04',
    kind: 'say',
    by: 'Iyo',
    lane: 0,
    text: 'canRefund compares calendar days on the server’s UTC clock, so 23:01 in Chicago lands on the next day. I need to know how the rest of the code stores times before I change it.',
    detail: ['Read window.ts · 22 lines', 'Ran pnpm test refunds · 2 passed, 1 failed'],
  },
  {
    id: 's0',
    at: '10:05',
    kind: 'fork',
    by: 'Sable',
    from: 'Iyo',
    lane: 1,
    branch: 'zones',
    text: 'How do bookings and emails handle time zones?',
  },
  {
    id: 's1',
    at: '10:05',
    kind: 'say',
    by: 'Sable',
    lane: 1,
    text: 'bookings/types.ts stores every time in UTC. email/send.ts converts to the client’s zone only when it formats a date.',
    detail: ['Read bookings/types.ts', 'Read email/send.ts'],
  },
  { id: 's2', at: '10:06', kind: 'join', by: 'Sable', lane: 1, branch: 'zones', text: '2 notes · 1 min' },
  { id: 't1', at: '10:06', kind: 'slot', slot: 'test-run', by: 'Iyo', lane: 0 },
  {
    id: 'i2',
    at: '10:07',
    kind: 'say',
    by: 'Iyo',
    lane: 0,
    text: 'Then the fix stays inside refunds: compare exact times with getTime() instead of calendar days.',
  },
  {
    id: 'b0',
    at: '10:08',
    kind: 'fork',
    by: 'Brennan',
    from: 'Iyo',
    lane: 1,
    branch: 'review',
    text: 'Review the 2-line change to window.ts',
  },
  {
    id: 'b1',
    at: '10:08',
    kind: 'say',
    by: 'Brennan',
    lane: 1,
    text: 'Reading window.ts and the 3 locked tests, then running them on my copy with the change.',
  },
  { id: 'b2', at: '10:09', kind: 'slot', slot: 'review', by: 'Brennan', lane: 1, also: ['Iyo'] },
  {
    id: 'b3',
    at: '10:09',
    kind: 'join',
    by: 'Brennan',
    lane: 1,
    branch: 'review',
    text: 'agrees with the fix · 1 suggestion',
  },
  {
    id: 'i3',
    at: '10:09',
    kind: 'waiting',
    by: 'Iyo',
    lane: 0,
    text: 'Suggested a change, waiting on you',
    file: 'window.ts',
    diff: '+2 −2',
  },
  { id: 'x1', at: '10:13', kind: 'slot', slot: 'boundary', by: 'Iyo', lane: 0 },
  { id: 'r1', at: '10:14', kind: 'slot', slot: 'recovering', by: 'Iyo', lane: 0 },
  { id: 'q1', at: '10:14', kind: 'slot', slot: 'preflight', by: 'Iyo', lane: 0 },
  { id: 'a1', at: '10:14', kind: 'slot', slot: 'plan', by: 'Iyo', lane: 0 },
]

/**
 * Where each agent works on this device. Only the driver writes, in the module's branch; a reviewer gets a read-only
 * copy at the commit it reviews; a researcher only reads and has no worktree of its own.
 */
export const WORKTREES: Record<string, { name: string | null; note: string }> = {
  Iyo: { name: M4.workOrder.branch, note: 'writes here' },
  Brennan: { name: 'm4-refunds-review', note: 'read-only copy at 3f2c91e' },
  Sable: { name: null, note: 'reads m4-refunds, no worktree' },
}

/** Each agent's thread, as the workspace lists it: a short title for its part of the job. */
export const THREAD_TITLES: Record<string, string> = {
  Iyo: 'Fix the refund window',
  Brennan: 'Review window.ts',
  Sable: 'Time zones in bookings',
}

/** Replies the input offers in each thread before you've typed anything ('team' for the team thread). */
export const SUGGESTIONS: Record<string, string[]> = {
  team: ['Where are we?', 'What’s left before hand back?'],
  Iyo: ['Why getTime() and not a date library?', 'Add a test for 23:59 in Chicago'],
  Brennan: ['What did you check so far?', 'Look at daylight-saving changes too'],
  Sable: ['Where else are dates formatted?'],
}
