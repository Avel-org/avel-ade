// SPIKE: the spike's engine as a process of its own, so a test can kill the engine itself (SIGKILL, mid-turn) and
// check that a new one picks the run back up from the database file alone.
//
// Configured by the SPIKE_ENGINE env var (JSON). Says what it's doing on stdout, one line each: `RUN <id>`,
// `AGENT <pid>`, `DONE <stopReason>`.

import { systemClock } from '../kernel/clock.ts'
import { idMaker } from '../kernel/ids.ts'
import { openDatabase } from '../db/db.ts'
import { SpikeRun } from './runner.ts'

type Config = {
  readonly dbPath: string
  readonly sessionId: string
  readonly profileId: string
  readonly cwd: string
  readonly agent: { readonly command: string; readonly args: string[]; readonly env: Record<string, string> }
  readonly prompt: string
}

const config = JSON.parse(process.env.SPIKE_ENGINE ?? '{}') as Config
const db = openDatabase(config.dbPath)
const run = new SpikeRun({
  db,
  clock: systemClock,
  newId: idMaker(systemClock),
  sessionId: config.sessionId,
  profileId: config.profileId,
  cwd: config.cwd,
  agent: config.agent,
})
await run.start()
process.stdout.write(`RUN ${run.runId}\nAGENT ${run.pid}\n`)
const stopReason = await run.prompt(config.prompt)
process.stdout.write(`DONE ${stopReason}\n`)
await run.stop()
db.close()
