// SPIKE: the recap a new session gets when the old one can't be brought back. Built from the log alone, and kept
// under a size budget: a recap past the agent's context is refused, and the run would be stuck.
//
// What it keeps, in order of need: the task (the run's first prompt), the latest plan, the files changed, then as many
// of the latest messages as fit. Anything left out is said to be left out.

import type { StoredEvent } from './log.ts'

export type Recap = {
  readonly text: string
  /** Messages included, and messages left out for room. */
  readonly kept: number
  readonly leftOut: number
}

/** Every recap starts with this, so an agent (and the fake agent) can tell it from a prompt. */
export const RECAP_HEADER =
  'Recap: you were interrupted, and this is a new session. Carry on from where this leaves off.'

const cut = (text: string, max: number) => (text.length <= max ? text : `${text.slice(0, Math.max(0, max - 7))} […cut]`)

export function buildRecap(events: readonly StoredEvent[], runId: string, budget: number): Recap {
  const ofRun = events.filter((e) => e.payload.runId === runId)
  const messages = ofRun
    .filter((e) => e.type === 'agent.message' && typeof e.payload.text === 'string')
    .map((e) => `${String(e.payload.from)}: ${String(e.payload.text)}`)
  const task = ofRun.find((e) => e.type === 'agent.message' && e.payload.from === 'person')
  const plan = ofRun.findLast((e) => e.type === 'agent.plan')
  const files = [
    ...new Set(
      ofRun.filter((e) => e.type === 'agent.tool' && e.payload.kind === 'write').map((e) => String(e.payload.path)),
    ),
  ]

  // The fixed part, each piece capped so no one piece can crowd out the rest.
  const quarter = Math.floor(budget / 4)
  const head = [RECAP_HEADER]
  if (task) head.push(`The task: ${cut(String(task.payload.text), quarter)}`)
  if (plan) {
    const entries = (plan.payload.entries as { content: string; status: string }[]).map(
      (entry) => `- [${entry.status}] ${entry.content}`,
    )
    head.push(cut(`The plan:\n${entries.join('\n')}`, quarter))
  }
  if (files.length > 0) head.push(cut(`Files you changed: ${files.join(', ')}`, quarter))
  const fixed = head.join('\n\n')

  // The latest messages that fit, newest first; each one capped too.
  const perMessage = Math.max(80, quarter)
  const room = budget - fixed.length - 120 // the heading line below
  const kept: string[] = []
  let used = 0
  for (let i = messages.length - 1; i >= 0; i--) {
    const line = cut(messages[i]!, perMessage)
    if (used + line.length + 1 > room) break
    kept.unshift(line)
    used += line.length + 1
  }
  const leftOut = messages.length - kept.length
  const heading =
    leftOut > 0
      ? `The conversation so far (the latest ${kept.length} of ${messages.length} messages; ${leftOut} earlier left out):`
      : 'The conversation so far:'
  const text = kept.length > 0 ? `${fixed}\n\n${heading}\n${kept.join('\n')}` : fixed
  return { text: cut(text, budget), kept: kept.length, leftOut }
}
