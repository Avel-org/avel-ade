// npm run db:demo: writes the demo session into engine/.data/engine.sqlite (ignored by git), the database that
// `npm run engine -- --dev --data-dir engine/.data` opens, so the desk can read a real log. `-- --fresh` starts again
// from an empty file. Demo data only.
import { existsSync, mkdirSync, readdirSync, rmSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { openDatabase } from '../src/db/db.ts'
import { seedDemoSession } from '../src/testing/demo-session.ts'

const dir = fileURLToPath(new URL('../.data', import.meta.url))
const path = `${dir}/engine.sqlite`
mkdirSync(dir, { recursive: true })

if (process.argv.includes('--fresh')) {
  for (const suffix of ['', '-wal', '-shm']) rmSync(`${path}${suffix}`, { force: true })
  for (const file of readdirSync(dir)) if (/^engine\.sqlite\.v\d+-.+\.bak$/.test(file)) rmSync(`${dir}/${file}`)
}

if (existsSync(path)) {
  const db = openDatabase(path)
  const sessions = db.read((r) => r.get<{ n: number }>('SELECT count(*) AS n FROM session'))!.n
  db.close()
  if (sessions > 0) {
    console.log(`${path} already has ${sessions} session(s). Run \`npm run db:demo -- --fresh\` to start again.`)
    process.exit(0)
  }
}

const { sessionId, events } = seedDemoSession(path)
console.log(`Wrote the demo session ${sessionId} (${events} events) to ${path}`)
console.log('Start the engine on it: npm run engine -- --dev --data-dir engine/.data')
