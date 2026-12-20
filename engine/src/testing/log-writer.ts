// A separate process that appends to one session's log, for the test that several writers at once never take the
// same number or leave a gap. `node log-writer.ts <db path> <session id> <count> <name>`.

import { openDatabase } from '../db/db.ts'
import { createBus } from '../kernel/bus.ts'
import { systemClock } from '../kernel/clock.ts'
import { idMaker } from '../kernel/ids.ts'
import { append } from '../modules/sessions/index.ts'

const [path, sessionId, count, name] = process.argv.slice(2)
const db = openDatabase(path!)
const ctx = { db, clock: systemClock, newId: idMaker(systemClock), bus: createBus() }
for (let i = 0; i < Number(count); i++) {
  const written = db.transact((tx) =>
    append(ctx, tx, sessionId!, {
      type: 'agent.message',
      actor: 'agent',
      payload: { from: 'agent', text: `${name} ${i}` },
    }),
  )
  if (!written.ok) throw new Error(written.error.message)
  await new Promise((resolve) => setTimeout(resolve, Math.random() * 2))
}
db.close()
