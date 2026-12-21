// The demo session: module M4 (Refunds) in Pair, with Iyo driving, as the desk's demo shows it. Written through the
// real sessions module, so the UI reads a real hash-chained log. Invented values only; the engine ships no data.
// `npm run db:demo` writes it into engine/.data/engine.sqlite, the database `npm run engine -- --data-dir engine/.data`
// opens.
import { seeded } from '../db/fixtures.ts'
import type { Ctx } from '../kernel/ctx.ts'
import { createBus } from '../kernel/bus.ts'
import { append, startSession, type EventInput } from '../modules/sessions/index.ts'

/** Adds the base rows (org, person, mission, module, lease, room) and the demo session's log. Returns the session. */
export function seedDemoSession(path: string): { sessionId: string; events: number } {
  const s = seeded(path, { session: false })
  const ctx: Ctx = { db: s.db, clock: s.clock, newId: s.newId, bus: createBus() }
  try {
    const started = startSession(ctx, { leaseId: s.ids.lease, roomId: s.ids.room, baseCommit: 'abc1234' })
    if (!started.ok) throw new Error(started.error.message)
    const sessionId = started.value.id
    const runId = s.newId()
    const suggestionId = s.newId()
    const person = s.ids.user

    const log: EventInput[] = [
      { type: 'lease.taken', actor: 'factory', payload: { leaseId: s.ids.lease, mode: 'pair', fencingToken: 1 } },
      { type: 'run.started', actor: 'engine', payload: { runId, profileId: 'demo-iyo', role: 'driver' } },
      {
        type: 'agent.plan',
        actor: 'agent',
        payload: {
          runId,
          steps: [
            { text: 'Read the refund window rule', state: 'done' },
            { text: 'Fix the 24-hour cutoff in window.ts', state: 'doing' },
            { text: 'Run the locked tests', state: 'todo' },
          ],
        },
      },
      {
        type: 'agent.message',
        actor: 'person',
        payload: { runId, from: 'person', by: person, text: 'Why does 24h + 1 min still get refunded?' },
      },
      {
        type: 'agent.tool',
        actor: 'agent',
        payload: { runId, tool: 'read', target: 'src/api/refunds/window.ts', detail: null, exitCode: null },
      },
      {
        type: 'agent.tool',
        actor: 'agent',
        payload: { runId, tool: 'run', target: 'pnpm test refunds', detail: '2 passed, 1 failed', exitCode: 1 },
      },
      {
        type: 'agent.message',
        actor: 'agent',
        payload: {
          runId,
          from: 'agent',
          by: 'Iyo',
          text: 'The cutoff compares calendar dates, so 24h + 1 min can land on the same day. Comparing getTime() fixes it.',
        },
      },
      {
        type: 'suggestion.proposed',
        actor: 'agent',
        payload: { runId, suggestionId, path: 'src/api/refunds/window.ts' },
      },
      {
        type: 'agent.state',
        actor: 'agent',
        payload: {
          runId,
          state: 'needs',
          text: 'Waiting for you to take or leave the change to window.ts',
          count: 1,
          command: null,
          decisionId: null,
        },
      },
    ]
    for (const input of log) {
      s.clock.advance(7_250)
      const written = ctx.db.transact((tx) => append(ctx, tx, sessionId, input))
      if (!written.ok) throw new Error(written.error.message)
    }
    return { sessionId, events: log.length + 1 }
  } finally {
    s.db.close()
  }
}
