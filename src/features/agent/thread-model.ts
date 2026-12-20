import type { DispatchSeat } from '@/contract/factory'
import { DISPATCH, type SeatState, type ThreadItem } from '@/demo/dispatch'

import type { Rail } from './rail'

// The thread as data, apart from how it's drawn: who each agent is, what it's doing, which entries each thread shows
// and how the rail runs past them. Pure functions, tested on their own (thread-model.test.ts).

export const seatOf = (name: string) => DISPATCH.team.find((s) => s.agent === name)

export const ROLE: Record<DispatchSeat['role'], string> = {
  driver: 'drives',
  reviewer: 'reviews',
  researcher: 'researches',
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

/** What each agent is doing now: the driver works or waits on you; in the demo, the helpers have finished. */
export const seatStates = (driver: string, driverNeeds: boolean): Record<string, SeatState> =>
  Object.fromEntries(
    DISPATCH.team.map((s) => [s.agent, s.agent === driver ? (driverNeeds ? 'waiting' : 'working') : 'done']),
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
