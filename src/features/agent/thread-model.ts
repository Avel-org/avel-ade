import {
  type Dispatch,
  type DispatchRole,
  type DispatchState,
  type Roster,
  ROLE_WORDS,
  type TaskDoc,
  writesModule,
} from '@/contract/factory'
import { DISPATCHES, ROSTER, type SeatState, TASK_DOCS, type ThreadItem } from '@/demo/dispatch'

import type { Rail } from './rail'

// The thread as data, apart from how it's drawn: who each agent is, what it's doing, which entries each thread shows
// and how the rail runs past them. Pure functions, tested on their own (thread-model.test.ts).

/**
 * One agent on the module's team, as the screens show it: its dispatch, joined with its roster row and task doc. Every
 * screen reads a seat, never the factory's lists, so a new role or agent needs no screen change.
 */
export interface Seat {
  agent: string
  role: DispatchRole
  /** the role in the factory's words, to follow a name ("Iyo builds it") */
  does: string
  /** its job on the roster */
  job: string
  model: string
  /** the tool on this device that runs its model, for its mark */
  tool: string
  /** what it was given */
  brief: string
  writes: boolean
  state: DispatchState
}

/** The tool that runs a model on this device, for its mark. */
export const toolOf = (model: string) =>
  /gpt/i.test(model) ? 'Codex' : /gemini/i.test(model) ? 'Gemini CLI' : 'Claude Code'

/**
 * A role's words after a name: "Builds it" becomes "builds it". The factory adds roles from time to time (CR-7, CR-8);
 * one this ADE doesn't know yet shows as its own name rather than failing.
 */
export const roleWords = (role: DispatchRole) => {
  const words: string = ROLE_WORDS[role] ?? role
  return words.charAt(0).toLowerCase() + words.slice(1)
}

/** The team, from the module's dispatches, the roster and the task docs. An agent off the roster still shows. */
export function seatsOf(dispatches: Dispatch[], roster: Roster, docs: TaskDoc[]): Seat[] {
  return dispatches.map((d) => {
    const r = roster.agents.find((a) => a.name === d.agent)
    const model = r?.model ?? 'Unknown model'
    return {
      agent: d.agent,
      role: d.role,
      does: roleWords(d.role),
      job: r?.does ?? ROLE_WORDS[d.role] ?? d.role,
      model,
      tool: toolOf(model),
      brief: docs.find((t) => t.dispatchId === d.id)?.body ?? '',
      writes: writesModule(d.role) && !r?.readOnly,
      state: d.state,
    }
  })
}

/** M4's team. */
export const TEAM = seatsOf(DISPATCHES, ROSTER, TASK_DOCS)

export const seatOf = (name: string) => TEAM.find((s) => s.agent === name)

/** The factory's dispatch states, as the four a seat shows. */
export const SEAT_STATE: Record<DispatchState, SeatState> = {
  pending: 'idle',
  ready: 'idle',
  starting: 'working',
  running: 'working',
  reporting: 'working',
  waiting_dependency: 'idle',
  blocked_on_you: 'waiting',
  succeeded: 'done',
  failed: 'done',
  // the factory's words for parked: "Stopped, needs your call"
  parked: 'waiting',
  cancelled: 'done',
}

export const SAYS: Record<SeatState, string> = {
  working: 'working',
  waiting: 'waiting on you',
  idle: 'idle',
  done: 'done',
}

export const LAMP: Record<SeatState, 'live' | 'needs' | 'off' | 'ok'> = {
  working: 'live',
  waiting: 'needs',
  idle: 'off',
  done: 'off',
}

/** A finished branch shows only its fork and join lines, unless it's been unfolded. */
export function foldBranches(items: ThreadItem[], unfolded: Set<string>): ThreadItem[] {
  const done = new Set(items.flatMap((t) => (t.kind === 'join' ? [t.branch] : [])))
  const out: ThreadItem[] = []
  let branch: string | null = null
  for (const t of items) {
    if (t.kind === 'fork') branch = t.branch
    if (t.kind === 'join') branch = null
    const hidden = branch !== null && t.kind !== 'fork' && done.has(branch) && !unfolded.has(branch)
    if (!hidden) out.push(t)
  }
  return out
}

/**
 * What each agent is doing now: the one driving on this device works or waits on you (the desk knows which); the
 * rest show their dispatch's state.
 */
export const seatStates = (driver: string, driverNeeds: boolean, team: Seat[] = TEAM): Record<string, SeatState> =>
  Object.fromEntries(
    team.map((s) => [s.agent, s.agent === driver ? (driverNeeds ? 'waiting' : 'working') : SEAT_STATE[s.state]]),
  )

/**
 * One agent's own thread: what you wrote to it, what it said, and the handoffs it was part of (asked by someone, or
 * asking someone), on one line with no branches.
 */
export function soloItems(agent: string, items: ThreadItem[]): ThreadItem[] {
  const opener: Record<string, string> = {}
  for (const t of items) if (t.kind === 'fork') opener[t.branch] = t.from
  return items.filter((t) => {
    if (t.kind === 'package') return true
    if (t.kind === 'you') return t.to === agent
    if (t.by === agent) return true
    if (t.kind === 'slot' && t.also?.includes(agent)) return true
    return (t.kind === 'fork' && t.from === agent) || (t.kind === 'join' && opener[t.branch] === agent)
  })
}

export function soloRails(items: ThreadItem[]): Rail[] {
  return items.map((t, i) =>
    i === 0 ? { through: [], from: 0 } : t.kind === 'live' ? { through: [], to: 0, tail: 0 } : { through: [0] },
  )
}

export function railsOf(items: ThreadItem[]): Rail[] {
  const active = new Set<number>()
  return items.map((it) => {
    if (it.kind === 'package') {
      active.add(0)
      return { through: [], from: 0 }
    }
    if (it.kind === 'fork') {
      const r: Rail = { through: [...active], fork: [0, it.lane], from: it.lane }
      active.add(it.lane)
      return r
    }
    if (it.kind === 'join' || it.kind === 'live') {
      active.delete(it.lane)
      return it.kind === 'join'
        ? { through: [...active], to: it.lane, join: [it.lane, 0] }
        : { through: [...active], to: it.lane, tail: it.lane }
    }
    return { through: [...active] }
  })
}
