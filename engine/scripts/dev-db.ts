// npm run db:dev: creates or upgrades the dev database at engine/.data/dev.sqlite (ignored by git) and says what's in
// it. `npm run db:dev -- --fresh` starts again from an empty file. The engine ships no data, so it starts empty.

import { existsSync, mkdirSync, readdirSync, rmSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { openDatabase } from '../src/db/db.ts'

const dir = fileURLToPath(new URL('../.data', import.meta.url))
const path = `${dir}/dev.sqlite`
mkdirSync(dir, { recursive: true })

if (process.argv.includes('--fresh')) {
  for (const suffix of ['', '-wal', '-shm']) rmSync(`${path}${suffix}`, { force: true })
  // and the copies made before upgrades, so an old one is never mistaken for a new one
  for (const file of readdirSync(dir)) if (/^dev\.sqlite\.v\d+-.+\.bak$/.test(file)) rmSync(`${dir}/${file}`)
}
const existed = existsSync(path)

const db = openDatabase(path, { onBackup: (backup) => console.log(`Copied the database before upgrading: ${backup}`) })
const count = (type: string) =>
  db.read((r) =>
    r.get<{ n: number }>(`SELECT count(*) AS n FROM sqlite_schema WHERE type = ? AND name NOT LIKE 'sqlite_%'`, [type]),
  )!.n

console.log(`${existed ? 'Opened' : 'Created'} ${path}`)
console.log(
  `Schema version ${db.version()}: ${count('table')} tables, ${count('trigger')} triggers, ${count('index')} indexes`,
)
console.log('Open it with any SQLite tool, e.g. `sqlite3 engine/.data/dev.sqlite`. Only the engine writes to it.')
db.close()
