import type { PresenceState } from '@/components/presence'
import type { Mode } from '@/demo/m4'
import type { DeskState } from '@/demo/states'
import type { Preflight, Sugg } from '@/features/desk/desk-context'

import type { AgentRun } from './use-agent-run'

export interface Presence {
  state: PresenceState
  /** the words in the pill: what the driver is doing, said plainly */
  text: string
}

/**
 * What the presence shows, worked out from the desk. One function, so the A, the LED ring and the pill never
 * disagree. The order matters: a state the demo shows first, then the agent's run, then pre-flight, then the suggestion.
 * "done" is green, so it's only ever a pass, and the words say "not verified": only a factory receipt verifies.
 */
export function presenceOf(d: {
  mode: Mode
  run: AgentRun
  demo?: DeskState
  preflight: Pick<Preflight, 'state' | 'passed'>
  sugg: Sugg
  driver: string
}): Presence {
  const { mode, run, demo, preflight, sugg, driver } = d
  if (demo === 'no-agents') return { state: 'paused', text: 'No coding agent yet' }
  if (demo === 'recovering') return { state: 'working', text: `Recovering ${driver} from the log` }
  if (demo === 'lease-lost') return { state: 'paused', text: 'Paused · not your lease' }
  if (demo === 'agent-failed') return { state: 'paused', text: `${driver} couldn’t start` }
  if (demo === 'loading') return { state: 'working', text: 'Opening the module…' }
  if (mode === 'agent' && !run.finished) {
    if (run.paused) return { state: 'paused', text: `Paused · ${driver} won’t touch files` }
    if (!run.choice) return { state: 'needs', text: 'Waiting on you · 1 decision' }
    return { state: 'working', text: `${driver} is editing window.ts` }
  }
  if (preflight.state === 'running') return { state: 'working', text: 'Running pre-flight' }
  if (preflight.passed) return { state: 'done', text: 'Pre-flight passed (not verified)' }
  if (mode === 'agent') return { state: 'idle', text: `${driver} finished the plan · run pre-flight` }
  if (mode === 'pair' && sugg === 'open') return { state: 'needs', text: `${driver}’s 2-line suggestion is waiting` }
  if (mode === 'solo') return { state: 'idle', text: `You drive · ${driver} is watching` }
  return { state: 'idle', text: `${driver} is watching the tests` }
}
