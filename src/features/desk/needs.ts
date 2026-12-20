import { M4, type Mode } from '@/demo/m4'
import { MISSIONS } from '@/demo/start'
import type { AgentRun } from '@/features/agent/use-agent-run'

import type { DeskApi } from './desk-context'

// What the YOU lamp counts and its drawer lists: things that wait on you, things under way, and things done, for this
// module, this mission or everything. Worked out from the desk (with the engine: from the log's open decisions and the
// factory's module states). Only "needs you" items light the lamp, and only those use the accent.

export type NeedScope = 'module' | 'mission' | 'all'
export type NeedKind = 'needs' | 'progress' | 'closed'
/** Where an item's button takes you. */
export type NeedGo = 'decision' | 'suggestion' | 'boundary' | 'preflight' | 'changes' | `receipt:${string}`

export interface NeedItem {
  id: string
  kind: NeedKind
  /** the narrowest scope it belongs to: a module item shows in all three */
  scope: Exclude<NeedScope, 'all'>
  where: string
  title: string
  go?: NeedGo
}

const HERE = M4.module
const HERE_ID = M4.module.split(' ')[0]
const MISSION = MISSIONS[0]

export function needsOf(d: {
  mode: Mode
  run: AgentRun
  sugg: DeskApi['sugg']
  boundary: DeskApi['boundary']
  preflight: DeskApi['preflight']
  committed: boolean
  sync: DeskApi['sync']
  driver: string
}): NeedItem[] {
  const items: NeedItem[] = []
  const add = (kind: NeedKind, id: string, title: string, go?: NeedGo) =>
    items.push({ id, kind, scope: 'module', where: HERE, title, go })

  if (d.mode === 'agent' && !d.run.choice) add('needs', 'decision', M4.decision.title, 'decision')
  if (d.mode === 'pair' && d.sugg === 'open')
    add('needs', 'suggestion', `${d.driver}’s suggestion in window.ts`, 'suggestion')
  if (d.boundary === 'open') add('needs', 'boundary', `${d.driver} tried to change ${M4.boundary.file}`, 'boundary')

  if (d.mode === 'agent' && d.run.choice && !d.run.finished && !d.run.paused)
    add('progress', 'run', `${d.driver} is fixing canRefund`)
  else add('progress', 'run', `${d.driver} is watching the tests`)
  if (d.preflight.state === 'running') add('progress', 'preflight', 'Pre-flight is running', 'preflight')
  if (d.sync === 'syncing' || d.sync === 'queued')
    add('progress', 'sync', d.sync === 'queued' ? 'A commit waits to reach the factory' : 'Sending a commit', 'changes')

  if (d.sugg === 'accepted') add('closed', 'accepted', `Took ${d.driver}’s suggestion`)
  if (d.sugg === 'rejected') add('closed', 'rejected', `Turned down ${d.driver}’s suggestion`)
  if (d.mode === 'agent' && d.run.choice) add('closed', 'decided', `Decided: ${M4.decision[d.run.choice]}`)
  if (d.boundary !== 'open')
    add('closed', 'boundary', d.boundary === 'kept' ? 'Kept the write blocked' : 'Allowed one read-only file')
  if (d.preflight.passed) add('closed', 'preflight', 'Pre-flight passed (not verified)', 'preflight')
  if (d.committed)
    add('closed', 'commit', d.sync === 'synced' ? 'Committed, on the module branch' : 'Committed', 'changes')

  // The rest of the mission, as the factory reports it.
  for (const m of MISSION.modules) {
    if (m.id === HERE_ID) continue
    const where = `${m.id} ${m.name}`
    if (m.state === 'taken') items.push({ id: m.id, kind: 'progress', scope: 'mission', where, title: m.note })
    if (m.state === 'handed-back')
      items.push({
        id: m.id,
        kind: 'closed',
        scope: 'mission',
        where,
        title: `Handed back · ${m.note}`,
        go: `receipt:${m.id}`,
      })
  }
  return items
}

/** The items a scope shows: a mission shows its modules' items too, and All shows every mission's. */
export const inScope = (items: NeedItem[], scope: NeedScope) =>
  items.filter((i) => scope === 'all' || i.scope === 'module' || scope === 'mission')
