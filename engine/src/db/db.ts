// Opening the database, running migrations, and the only way to write: `db.transact()`.
//
// One SQLite file per device, through Node's built-in `node:sqlite`. The engine is its only writer. Store functions
// take a `Tx` (inside a transaction) or a `Reader`, never the database itself, so a write can't happen outside a
// transaction (docs/database.md §5).

import { DatabaseSync, type SQLInputValue, type StatementResultingChanges } from 'node:sqlite'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { Result } from '../kernel/result.ts'

export const MIGRATIONS_DIR = fileURLToPath(new URL('./migrations', import.meta.url))

type Row = Record<string, SQLInputValue>
type Params = readonly SQLInputValue[] | Readonly<Record<string, SQLInputValue>>

/** Reads only. What a store function gets when it doesn't write. */
export type Reader = {
  readonly get: <T = Row>(sql: string, params?: Params) => T | undefined
  readonly all: <T = Row>(sql: string, params?: Params) => T[]
}

/** Reads and writes, inside one transaction. */
export type Tx = Reader & {
  readonly run: (sql: string, params?: Params) => StatementResultingChanges
  /**
   * Runs `fn` once this transaction has committed, never if it rolls back: for telling others about a change (waking a
   * subscriber) only when the change is real. It runs on the next microtask, outside the transaction.
   */
  readonly afterCommit: (fn: () => void) => void
}

export type Db = {
  /**
   * Runs `fn` in one IMMEDIATE transaction: the row and its event are written together or not at all. Commits when `fn`
   * returns an ok Result; rolls back when it returns an error Result or throws.
   */
  readonly transact: <T, E>(fn: (tx: Tx) => Result<T, E>) => Result<T, E>
  readonly read: <T>(fn: (reader: Reader) => T) => T
  readonly close: () => void
  /** The schema version, from `PRAGMA user_version`. */
  readonly version: () => number
  /** For tests and tools only: the raw connection. Never used by a module. */
  readonly raw: DatabaseSync
}

export type Migration = { readonly version: number; readonly name: string; readonly sql: string }

/** The numbered migrations, `NNNN_name.sql`, in order. Forward only. */
export function loadMigrations(dir = MIGRATIONS_DIR): Migration[] {
  const migrations = readdirSync(dir)
    .filter((file) => file.endsWith('.sql'))
    .sort()
    .map((file) => {
      const match = /^(\d{4})_([a-z0-9_]+)\.sql$/.exec(file)
      if (!match) throw new Error(`Migration file ${file} must be named NNNN_name.sql`)
      return { version: Number(match[1]), name: match[2]!, sql: readFileSync(join(dir, file), 'utf8') }
    })
  migrations.forEach((m, i) => {
    if (m.version !== i + 1)
      throw new Error(`Migrations must be numbered 1, 2, 3… with no gaps; found ${m.version} at ${i + 1}`)
  })
  return migrations
}

export type OpenOptions = {
  /** Where the migrations live; tests point this at a folder of their own. */
  readonly migrationsDir?: string
  /** Called with the backup's path when a database with data is copied before an upgrade. */
  readonly onBackup?: (path: string) => void
}

/** Opens (or creates) the database at `path`, or `:memory:`, and brings it up to the latest migration. */
export function openDatabase(path: string, options: OpenOptions = {}): Db {
  const raw = new DatabaseSync(path)
  try {
    raw.exec('PRAGMA busy_timeout = 5000')
    // A REPLACE deletes the row it replaces; with recursive triggers on, that delete meets the no-delete triggers too.
    raw.exec('PRAGMA recursive_triggers = ON')
    if (path !== ':memory:') raw.exec('PRAGMA journal_mode = WAL')
    migrate(raw, path, loadMigrations(options.migrationsDir), options.onBackup)
    raw.exec('PRAGMA foreign_keys = ON')
  } catch (error) {
    raw.close()
    throw error
  }
  return wrap(raw)
}

function userVersion(raw: DatabaseSync): number {
  return Number((raw.prepare('PRAGMA user_version').get() as { user_version: number }).user_version)
}

function rollback(raw: DatabaseSync) {
  // SQLite may already have rolled back (a full disk, RAISE(ROLLBACK)); rolling back again would hide the real error.
  if (raw.isTransaction) raw.exec('ROLLBACK')
}

/** A backup path that doesn't exist yet, so every upgrade gets a fresh copy. */
function backupPath(path: string, version: number): string {
  const stamp = new Date().toISOString().replace(/[:.]/g, '-')
  let candidate = `${path}.v${version}-${stamp}.bak`
  for (let n = 2; existsSync(candidate); n++) candidate = `${path}.v${version}-${stamp}-${n}.bak`
  return candidate
}

function migrate(raw: DatabaseSync, path: string, migrations: Migration[], onBackup?: (path: string) => void) {
  const current = userVersion(raw)
  const latest = migrations.length
  if (current > latest) {
    throw new Error(`The database is at version ${current}, newer than this engine knows (${latest}). Update the ADE.`)
  }
  const pending = migrations.slice(current)
  if (pending.length === 0) return

  // A database with data is copied before it's upgraded.
  if (current > 0 && path !== ':memory:') {
    const backup = backupPath(path, current)
    raw.exec(`VACUUM INTO '${backup.replaceAll("'", "''")}'`)
    onBackup?.(backup)
  }

  // Foreign keys are off while migrations run, so a migration can rebuild a table the SQLite way (create, copy, drop,
  // rename). Each one must leave every link whole: foreign_key_check runs before its commit.
  raw.exec('PRAGMA foreign_keys = OFF')
  for (const migration of pending) {
    raw.exec('BEGIN IMMEDIATE')
    try {
      raw.exec(migration.sql)
      const broken = raw.prepare('PRAGMA foreign_key_check').all()
      if (broken.length > 0)
        throw new Error(`It leaves ${broken.length} broken links: ${JSON.stringify(broken.slice(0, 3))}`)
      raw.exec(`PRAGMA user_version = ${migration.version}`)
      raw.exec('COMMIT')
    } catch (error) {
      rollback(raw)
      throw new Error(`Migration ${migration.version} (${migration.name}) failed and was rolled back`, { cause: error })
    }
  }
}

function wrap(raw: DatabaseSync): Db {
  const get = <T>(sql: string, params: Params) =>
    (Array.isArray(params)
      ? raw.prepare(sql).get(...(params as SQLInputValue[]))
      : raw.prepare(sql).get(params as Row)) as T | undefined
  const all = <T>(sql: string, params: Params) =>
    (Array.isArray(params)
      ? raw.prepare(sql).all(...(params as SQLInputValue[]))
      : raw.prepare(sql).all(params as Row)) as T[]
  const run = (sql: string, params: Params) =>
    Array.isArray(params) ? raw.prepare(sql).run(...(params as SQLInputValue[])) : raw.prepare(sql).run(params as Row)

  // Reads can't write: query_only is on for the length of read(), unless a transaction is already writing.
  const reader: Reader = { get: (sql, params = []) => get(sql, params), all: (sql, params = []) => all(sql, params) }

  return {
    raw,
    read: (fn) => {
      if (raw.isTransaction) return fn(reader)
      raw.exec('PRAGMA query_only = ON')
      try {
        return fn(reader)
      } finally {
        raw.exec('PRAGMA query_only = OFF')
      }
    },
    version: () => userVersion(raw),
    close: () => raw.close(),
    transact: (fn) => {
      if (raw.isTransaction) throw new Error('transact() was called inside a transaction; pass the Tx down instead')
      // A Tx works only while its transaction is open, so one kept for later can't write in autocommit.
      let open = true
      const live = () => {
        if (!open) throw new Error('This Tx belongs to a transaction that has ended; write inside db.transact()')
      }
      const committed: (() => void)[] = []
      const tx: Tx = {
        get: (sql, params = []) => (live(), get(sql, params)),
        all: (sql, params = []) => (live(), all(sql, params)),
        run: (sql, params = []) => (live(), run(sql, params)),
        afterCommit: (hook) => (live(), void committed.push(hook)),
      }
      raw.exec('BEGIN IMMEDIATE')
      try {
        const result = fn(tx)
        raw.exec(result.ok ? 'COMMIT' : 'ROLLBACK')
        if (result.ok) for (const hook of committed) queueMicrotask(hook)
        return result
      } catch (error) {
        rollback(raw)
        throw error
      } finally {
        open = false
      }
    },
  }
}
