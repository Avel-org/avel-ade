// Demo data: the factory's roster, M4 Refunds' dispatches (its team), and the thread they write. The roster is the
// factory's table as of Dec 20; the dispatches, task docs, times and hashes are made up.
import type { Dispatch, Roster, TaskDoc } from '@/contract/factory'

import { M4 } from './m4'

/** The factory's roster: who can be dispatched, to which roles. A new agent is a new row here (the factory's data). */
export const ROSTER = {
  version: 'roster-14',
  agents: [
    {
      name: 'Canon',
      team: 'factory',
      does: 'Runs planning: interviews you and drafts the plan',
      model: 'Opus 5.5',
      effort: 'high',
      roles: [],
    },
    {
      name: 'Nemi',
      team: 'factory',
      does: 'Builds the design system as each project’s first module',
      model: 'Opus',
      roles: ['build'],
    },
    {
      name: 'Atlas',
      team: 'factory',
      does: 'Fixes CI, deploys and docs; opens upkeep proposals',
      model: 'Opus',
      effort: 'medium',
      roles: ['build'],
    },
    {
      name: 'Zero',
      team: 'frontend',
      lead: true,
      does: 'Writes the screen contract for each feature; reviews every frontend module',
      model: 'Opus',
      roles: ['ui-contract', 'review-frontend'],
    },
    { name: 'Fantem', team: 'frontend', does: 'Builds shared components', model: 'Opus', roles: ['build'] },
    { name: 'Leon', team: 'frontend', does: 'Builds the screens', model: 'Opus', roles: ['build'] },
    {
      name: 'Ghost',
      team: 'frontend',
      does: 'Builds the data layer',
      model: 'Opus',
      effort: 'medium',
      roles: ['build'],
    },
    {
      name: 'Axis',
      team: 'backend',
      lead: true,
      does: 'Writes the API contract for each feature; reviews every backend module',
      model: 'Opus',
      roles: ['api-contract', 'review-backend'],
    },
    { name: 'Soap', team: 'backend', does: 'Builds the API and data', model: 'Opus', roles: ['build'] },
    {
      name: 'Iyo',
      team: 'backend',
      does: 'Builds integrations: payments, email, calendars',
      model: 'Opus',
      roles: ['build'],
    },
    {
      name: 'Brennan',
      team: 'reviewers',
      readOnly: true,
      does: 'Reviews against the spec; rules on test disputes',
      model: 'Opus',
      roles: ['review-spec'],
    },
    {
      name: 'Zane',
      team: 'reviewers',
      readOnly: true,
      does: 'Security review (OWASP ASVS) for sign-in, payments, personal data',
      model: 'Opus',
      roles: ['review-security'],
    },
    {
      name: 'Leah',
      team: 'reviewers',
      readOnly: true,
      does: 'Accessibility and performance',
      model: 'Sonnet 5.5',
      effort: 'medium',
      roles: ['review-a11y-perf'],
    },
    {
      name: 'Fenn',
      team: 'testing',
      does: 'Frontend tests, plus one exploratory pass per project',
      model: 'Sonnet',
      roles: ['test-e2e'],
    },
    { name: 'Rigg', team: 'testing', does: 'Backend tests', model: 'Sonnet', effort: 'medium', roles: ['test-unit'] },
    { name: 'Breach', team: 'testing', does: 'Red team: attacks the running app', model: 'Opus', roles: ['red-team'] },
  ],
} satisfies Roster

const run = (n: number, agent: string, role: Dispatch['role'], state: Dispatch['state'], step: string): Dispatch => ({
  id: `d-m4-${n}`,
  missionId: 'm-booking',
  moduleRunId: 'run-m4',
  agent,
  role,
  state,
  wave: 2,
  pass: 1,
  resultCommit: state === 'succeeded' ? '3f2c91e' : null,
  plain: { summary: M4.module, role: '', step },
})

/** M4 Refunds' team: its dispatches. The builder writes; the reviewers read; Rigg wrote the locked tests first. */
export const DISPATCHES = [
  run(1, 'Iyo', 'build', 'running', 'Working'),
  run(2, 'Brennan', 'review-spec', 'succeeded', 'Done'),
  run(3, 'Axis', 'review-backend', 'succeeded', 'Done'),
  run(4, 'Rigg', 'test-unit', 'succeeded', 'Done'),
] satisfies Dispatch[]

/** What each dispatched agent was given (its task doc). */
export const TASK_DOCS = [
  {
    dispatchId: 'd-m4-1',
    version: 1,
    hash: 'a41f',
    body: 'Fix canRefund so the 3 locked tests pass. Change only src/api/refunds/**.',
  },
  {
    dispatchId: 'd-m4-2',
    version: 1,
    hash: 'b07c',
    body: 'Answer how bookings store times when Iyo asks; review the server-side change before hand back.',
  },
  {
    dispatchId: 'd-m4-3',
    version: 1,
    hash: 'c93e',
    body: 'Check each change Iyo suggests against the plan before it reaches you. Read and run, never write.',
  },
  {
    dispatchId: 'd-m4-4',
    version: 1,
    hash: 'd2a8',
    body: 'Write the refund-window tests from the plan, then lock them.',
  },
] satisfies TaskDoc[]

/** The module's brief and DISPATCH.md's fingerprint, at the head of the team thread. */
export const MISSION_DOC = {
  brief: 'Refuse refunds asked for more than 24 hours after booking, in every time zone.',
  hash: '5e0c7a91d2f84b6e3a17c09d4f2b8e61a7c3d5f90b4e2a18c6d7f3e5b9a0c412',
  at: '10:02',
}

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
    by: 'Axis',
    from: 'Iyo',
    lane: 1,
    branch: 'zones',
    text: 'How do bookings and emails handle time zones?',
  },
  {
    id: 's1',
    at: '10:05',
    kind: 'say',
    by: 'Axis',
    lane: 1,
    text: 'bookings/types.ts stores every time in UTC. email/send.ts converts to the client’s zone only when it formats a date.',
    detail: ['Read bookings/types.ts', 'Read email/send.ts'],
  },
  { id: 's2', at: '10:06', kind: 'join', by: 'Axis', lane: 1, branch: 'zones', text: '2 notes · 1 min' },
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
  Axis: { name: null, note: 'reads m4-refunds, no worktree' },
  Rigg: { name: null, note: 'finished: wrote the locked tests' },
}

/** Each agent's thread, as the workspace lists it: a short title for its part of the job. */
export const THREAD_TITLES: Record<string, string> = {
  Iyo: 'Fix the refund window',
  Brennan: 'Review window.ts',
  Axis: 'Time zones in bookings',
  Rigg: 'Wrote the refund tests',
}

/** Replies the input offers in each thread before you've typed anything ('team' for the team thread). */
export const SUGGESTIONS: Record<string, string[]> = {
  team: ['Where are we?', 'What’s left before hand back?'],
  Iyo: ['Why getTime() and not a date library?', 'Add a test for 23:59 in Chicago'],
  Brennan: ['What did you check so far?', 'Look at daylight-saving changes too'],
  Axis: ['Where else are dates formatted?'],
  Rigg: ['Why is 24h + 1 min refused?'],
}
