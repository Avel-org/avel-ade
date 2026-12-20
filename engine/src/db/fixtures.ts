// Test fixtures: the smallest valid rows, built by the tests themselves (the engine ships no data). Invented values
// only. Writes go straight to the raw connection because these set up a state; modules write through db.transact().

import { createHash } from 'node:crypto'
import type { DatabaseSync, SQLInputValue } from 'node:sqlite'
import { testClock } from '../kernel/clock.ts'
import { idMaker } from '../kernel/ids.ts'
import { openDatabase } from './db.ts'

export const sha = (text: string) => createHash('sha256').update(text).digest('hex')
export const T0 = Date.UTC(2026, 11, 19, 12, 0, 0)

export function insert(raw: DatabaseSync, table: string, row: Record<string, SQLInputValue>) {
  const keys = Object.keys(row)
  raw
    .prepare(`INSERT INTO ${table} (${keys.join(', ')}) VALUES (${keys.map(() => '?').join(', ')})`)
    .run(...Object.values(row))
}

/**
 * A fresh database (in memory unless a file path is given) with one org, person, mission, module, active lease, local
 * room and open session. The session is inserted bare, with no log; leave it out (`session: false`) to start sessions
 * through the sessions module instead.
 */
export function seeded(path = ':memory:', options: { session?: boolean } = {}) {
  const db = openDatabase(path)
  const clock = testClock(T0)
  const newId = idMaker(clock)
  const raw = db.raw
  const ids = {
    org: newId(),
    user: newId(),
    mission: newId(),
    module: newId(),
    lease: newId(),
    room: newId(),
    session: newId(),
  }
  insert(raw, 'org', { id: ids.org, name: 'Demo Org', fetched_at: T0 })
  insert(raw, 'user', {
    id: ids.user,
    org_id: ids.org,
    name: 'Demo Person',
    email: 'person@example.test',
    fetched_at: T0,
  })
  insert(raw, 'mission', { id: ids.mission, org_id: ids.org, name: 'Demo mission', fetched_at: T0 })
  insert(raw, 'work_order', workOrder(ids.module, ids.mission))
  insert(raw, 'lease', lease(ids.lease, ids.module, ids.user))
  insert(raw, 'room', {
    id: ids.room,
    kind: 'local',
    worktree_path: '/tmp/demo',
    egress: 'audit_only',
    state: 'ready',
    created_at: T0,
  })
  if (options.session !== false)
    insert(raw, 'session', {
      id: ids.session,
      lease_id: ids.lease,
      room_id: ids.room,
      base_commit: 'abc1234',
      state: 'active',
      started_at: T0,
    })
  return { db, raw, clock, newId, ids }
}

export const workOrder = (moduleId: string, missionId: string, ref = 'M4') => ({
  module_id: moduleId,
  mission_id: missionId,
  ref,
  name: 'Refunds',
  goal: 'Demo goal',
  branch: `module/${ref.toLowerCase()}`,
  base_commit: 'abc1234',
  version: 1,
  holdouts_deciding: 3,
  holdouts_advisory: 8,
  advisory_budget: 2,
  advisory_remaining: 2,
  advisory_set_version: 1,
  budget_limit: 0,
  budget_spent: 0,
  fetched_at: T0,
})

export const lease = (id: string, moduleId: string, holderId: string, state = 'active') => ({
  id,
  module_id: moduleId,
  holder_id: holderId,
  mode: 'pair',
  state,
  fencing_token: 1,
  taken_at: T0,
  last_beat_at: T0,
  expires_at: T0 + 60_000,
  row_version: 1,
})

/** Appends event `seq` to a session's log, chained to `prev`, and returns its hash. */
export function appendEvent(
  raw: DatabaseSync,
  sessionId: string,
  seq: number,
  prev: string | null,
  id = `${sessionId}-e${seq}`,
) {
  const hash = sha(`${sessionId}:${seq}:${prev ?? ''}`)
  insert(raw, 'event', {
    session_id: sessionId,
    seq,
    id,
    type: seq === 0 ? 'session.started' : 'agent.message',
    actor: seq === 0 ? 'engine' : 'agent',
    prev,
    hash,
    payload: '{}',
    at: T0 + seq,
  })
  return hash
}

export function agentProfile(raw: DatabaseSync, id: string) {
  insert(raw, 'agent_profile', {
    id,
    harness: 'acp',
    adapter: 'acp',
    persona: 'Iyo',
    product: 'Demo agent',
    model: 'demo-model',
    command: 'demo-agent',
    args: '[]',
    default_role: 'driver',
    added_at: T0,
  })
}

export function agentRun(raw: DatabaseSync, id: string, sessionId: string, profileId: string, role = 'driver') {
  insert(raw, 'agent_run', {
    id,
    session_id: sessionId,
    profile_id: profileId,
    role,
    state: 'working',
    paused: 0,
    started_at: T0,
  })
}
