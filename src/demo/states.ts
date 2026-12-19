// States of the desk that the demo can show on request (?demo=… or the palette's "Show a state"), so each one can be
// seen and styled without the engine. With the engine, each comes from an event: lease.lost, run.interrupted, …
export const DESK_STATES = [
  { id: 'lease-lost', label: 'Lost the lease' },
  { id: 'offline', label: 'Can’t reach the factory' },
  { id: 'update', label: 'The ADE needs an update' },
  { id: 'chain', label: 'The log’s record is broken' },
  { id: 'recovering', label: 'Agent stopped, recovering' },
  { id: 'no-agents', label: 'No coding agent yet' },
  { id: 'loading', label: 'Opening the module' },
  { id: 'agent-failed', label: 'The agent couldn’t start' },
  { id: 'preflight-error', label: 'Pre-flight couldn’t run' },
] as const

export type DeskState = (typeof DESK_STATES)[number]['id']

export const isDeskState = (v: unknown): v is DeskState => DESK_STATES.some((s) => s.id === v)
