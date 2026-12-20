// Opening, migrating and writing (docs/database.md §2 and §5).

import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { appError, err, ok } from '../kernel/result.ts'
import { MIGRATIONS_DIR, openDatabase, type Db, type Tx } from './db.ts'
import { agentProfile, appendEvent, insert, lease, seeded, T0, workOrder } from './fixtures.ts'

const opened: Db[] = []
const open = (...args: Parameters<typeof openDatabase>) => {
  const db = openDatabase(...args)
  opened.push(db)
  return db
}
afterEach(() => {
  for (const db of opened.splice(0)) if (db.raw.isOpen) db.close()
})

const counts = (db: Db) =>
  db.read((r) =>
    r.all<{ type: string; n: number }>(
      `SELECT type, count(*) AS n FROM sqlite_schema WHERE name NOT LIKE 'sqlite_%' GROUP BY type ORDER BY type`,
    ),
  )

describe('migrations', () => {
  it('bring an empty database to the latest version', () => {
    const db = open(':memory:')
    expect(db.version()).toBe(2)
    expect(counts(db)).toEqual([
      { type: 'index', n: 9 },
      { type: 'table', n: 34 },
      { type: 'trigger', n: 45 },
    ])
  })

  it('do nothing when a database is already current', () => {
    const dir = mkdtempSync(join(tmpdir(), 'avel-db-'))
    const path = join(dir, 'engine.sqlite')
    open(path).close()
    const again = open(path)
    expect(again.version()).toBe(2)
    expect(readdirSync(dir).filter((f) => f.endsWith('.bak'))).toEqual([])
  })

  /** A folder holding the real first migration, and a database at version 1 with one setting in it. */
  function atVersionOne() {
    const dir = mkdtempSync(join(tmpdir(), 'avel-db-'))
    const migrations = join(dir, 'migrations')
    const path = join(dir, 'engine.sqlite')
    mkdirSync(migrations)
    copyFileSync(join(MIGRATIONS_DIR, '0001_init.sql'), join(migrations, '0001_init.sql'))
    const first = open(path, { migrationsDir: migrations })
    insert(first.raw, 'setting', { key: 'theme', value: '"signal-dark"', updated_at: T0 })
    first.close()
    return { dir, migrations, path }
  }

  it('copy a database with data first, and roll back a migration that fails', () => {
    const { migrations, path } = atVersionOne()
    writeFileSync(join(migrations, '0002_broken.sql'), 'ALTER TABLE setting ADD COLUMN note TEXT;\nTHIS IS NOT SQL;')
    const backups: string[] = []
    expect(() => open(path, { migrationsDir: migrations, onBackup: (b) => backups.push(b) })).toThrow(
      /Migration 2 \(broken\) failed and was rolled back/,
    )
    expect(backups).toHaveLength(1)
    expect(backups[0]).toMatch(/engine\.sqlite\.v1-.+\.bak$/)
    expect(existsSync(backups[0]!)).toBe(true)

    // reopened with only the first migration, it's as it was before the failed upgrade
    rmSync(join(migrations, '0002_broken.sql'))
    const after = open(path, { migrationsDir: migrations })
    expect(after.version()).toBe(1)
    expect(after.read((r) => r.all('PRAGMA table_info(setting)')).map((c) => c.name)).not.toContain('note')
    expect(after.read((r) => r.get('SELECT value FROM setting WHERE key = ?', ['theme']))).toEqual({
      value: '"signal-dark"',
    })
  })

  it('make a fresh copy on every upgrade attempt, never reuse an old one', () => {
    const { migrations, path } = atVersionOne()
    writeFileSync(join(migrations, '0002_broken.sql'), 'THIS IS NOT SQL;')
    const backups: string[] = []
    expect(() => open(path, { migrationsDir: migrations, onBackup: (b) => backups.push(b) })).toThrow(/rolled back/)
    expect(() => open(path, { migrationsDir: migrations, onBackup: (b) => backups.push(b) })).toThrow(/rolled back/)
    expect(new Set(backups).size).toBe(2)
    expect(backups.every((b) => existsSync(b))).toBe(true)
  })

  it('let a migration rebuild a table that others link to, the SQLite way', () => {
    const { migrations, path } = atVersionOne()
    const seed = open(path, { migrationsDir: migrations })
    // a session links to the room, so dropping room with foreign keys on would fail
    insert(seed.raw, 'org', { id: 'org-1', name: 'Demo Org', fetched_at: T0 })
    insert(seed.raw, 'user', {
      id: 'user-1',
      org_id: 'org-1',
      name: 'Demo',
      email: 'demo@example.test',
      fetched_at: T0,
    })
    insert(seed.raw, 'mission', { id: 'mission-1', org_id: 'org-1', name: 'Demo mission', fetched_at: T0 })
    insert(seed.raw, 'work_order', workOrder('module-1', 'mission-1'))
    insert(seed.raw, 'lease', lease('lease-1', 'module-1', 'user-1'))
    insert(seed.raw, 'room', {
      id: 'room-1',
      kind: 'local',
      worktree_path: '/tmp/demo',
      egress: 'audit_only',
      state: 'ready',
      created_at: T0,
    })
    insert(seed.raw, 'session', {
      id: 'session-1',
      lease_id: 'lease-1',
      room_id: 'room-1',
      base_commit: 'abc1234',
      state: 'active',
      started_at: T0,
    })
    seed.close()
    // change room's CHECK: create, copy, drop, rename, and put its trigger back
    writeFileSync(
      join(migrations, '0002_room_rebuild.sql'),
      `CREATE TABLE room_new (
        id TEXT NOT NULL PRIMARY KEY, kind TEXT NOT NULL CHECK (kind IN ('local', 'cloud', 'shared')),
        worktree_path TEXT, remote_room_id TEXT, egress TEXT NOT NULL, state TEXT NOT NULL, created_at INTEGER NOT NULL
      ) STRICT;
      INSERT INTO room_new SELECT * FROM room;
      DROP TRIGGER room_no_delete;
      DROP TABLE room;
      ALTER TABLE room_new RENAME TO room;
      CREATE TRIGGER room_no_delete BEFORE DELETE ON room BEGIN SELECT RAISE(ABORT, 'nothing is deleted'); END;`,
    )
    const db = open(path, { migrationsDir: migrations })
    expect(db.version()).toBe(2)
    expect(db.read((r) => r.get('SELECT id FROM room'))).toEqual({ id: 'room-1' })
    expect(db.read((r) => r.get('SELECT room_id FROM session'))).toEqual({ room_id: 'room-1' })
    expect(db.read((r) => r.get<{ foreign_keys: number }>('PRAGMA foreign_keys'))?.foreign_keys).toBe(1)
  })

  it('turn a solo lease into pair, keep its links, and drop the agent character (0002)', () => {
    const { migrations, path } = atVersionOne()
    const v1 = open(path, { migrationsDir: migrations })
    insert(v1.raw, 'org', { id: 'org-1', name: 'Demo Org', fetched_at: T0 })
    insert(v1.raw, 'user', { id: 'user-1', org_id: 'org-1', name: 'Demo', email: 'demo@example.test', fetched_at: T0 })
    insert(v1.raw, 'mission', { id: 'mission-1', org_id: 'org-1', name: 'Demo mission', fetched_at: T0 })
    insert(v1.raw, 'work_order', workOrder('module-1', 'mission-1'))
    insert(v1.raw, 'work_order', workOrder('module-2', 'mission-1'))
    insert(v1.raw, 'lease', { ...lease('lease-solo', 'module-1', 'user-1'), mode: 'solo' })
    insert(v1.raw, 'lease', { ...lease('lease-agent', 'module-2', 'user-1', 'released'), mode: 'agent' })
    insert(v1.raw, 'room', {
      id: 'room-1',
      kind: 'local',
      worktree_path: '/tmp/demo',
      egress: 'audit_only',
      state: 'ready',
      created_at: T0,
    })
    insert(v1.raw, 'session', {
      id: 'session-1',
      lease_id: 'lease-solo',
      room_id: 'room-1',
      base_commit: 'abc1234',
      state: 'active',
      started_at: T0,
    })
    agentProfile(v1.raw, 'agent-1')
    v1.raw.exec(`UPDATE agent_profile SET character = '{"body":"round"}'`)
    v1.close()

    copyFileSync(join(MIGRATIONS_DIR, '0002_no_solo.sql'), join(migrations, '0002_no_solo.sql'))
    const db = open(path, { migrationsDir: migrations })
    expect(db.version()).toBe(2)
    expect(db.read((r) => r.all('SELECT id, mode FROM lease ORDER BY id'))).toEqual([
      { id: 'lease-agent', mode: 'agent' },
      { id: 'lease-solo', mode: 'pair' },
    ])
    expect(db.read((r) => r.get('SELECT lease_id FROM session'))).toEqual({ lease_id: 'lease-solo' })
    const columns = db.read((r) => r.all<{ name: string }>('PRAGMA table_info(agent_profile)')).map((c) => c.name)
    expect(columns).not.toContain('character')
    expect(db.read((r) => r.get('SELECT persona FROM agent_profile'))).toEqual({ persona: 'Iyo' })

    // the rebuilt table keeps its rules: no solo, one active lease per module, nothing deleted
    expect(() => insert(db.raw, 'lease', { ...lease('lease-new', 'module-2', 'user-1'), mode: 'solo' })).toThrow(
      /CHECK constraint failed/,
    )
    expect(() => insert(db.raw, 'lease', lease('lease-twin', 'module-1', 'user-1'))).toThrow(/UNIQUE constraint/)
    expect(() => db.raw.exec("DELETE FROM lease WHERE id = 'lease-agent'")).toThrow(/nothing is deleted/)
    expect(counts(db)).toEqual(counts(open(':memory:')))
  })

  it('refuse a migration that leaves a broken link', () => {
    const { migrations, path } = atVersionOne()
    writeFileSync(
      join(migrations, '0002_orphan.sql'),
      `INSERT INTO user (id, org_id, name, email, fetched_at) VALUES ('u1', 'no-such-org', 'Demo', 'demo@example.test', 0);`,
    )
    expect(() => open(path, { migrationsDir: migrations })).toThrow(/rolled back/)
  })

  it('refuse a database newer than the engine', () => {
    const dir = mkdtempSync(join(tmpdir(), 'avel-db-'))
    const path = join(dir, 'engine.sqlite')
    const db = open(path)
    db.raw.exec('PRAGMA user_version = 9')
    db.close()
    expect(() => open(path)).toThrow(/newer than this engine knows/)
  })
})

describe('transact', () => {
  const rows = (db: Db) =>
    db.read((r) =>
      r.get<{ settings: number; events: number }>(
        'SELECT (SELECT count(*) FROM setting) AS settings, (SELECT count(*) FROM event) AS events',
      ),
    )

  it('writes a row and its event together', () => {
    const { db, ids } = seeded()
    opened.push(db)
    const result = db.transact((tx) => {
      tx.run('INSERT INTO setting (key, value, updated_at) VALUES (?, ?, ?)', ['glass', 'true', T0])
      appendEvent(db.raw, ids.session, 0, null)
      return ok('saved')
    })
    expect(result).toEqual({ ok: true, value: 'saved' })
    expect(rows(db)).toEqual({ settings: 1, events: 1 })
  })

  it('writes neither when the work returns an error', () => {
    const { db, ids } = seeded()
    opened.push(db)
    const result = db.transact((tx) => {
      tx.run('INSERT INTO setting (key, value, updated_at) VALUES (?, ?, ?)', ['glass', 'true', T0])
      appendEvent(db.raw, ids.session, 0, null)
      return err(appError('STALE_VERSION', 'The row changed', { retryable: true }))
    })
    expect(result.ok).toBe(false)
    expect(rows(db)).toEqual({ settings: 0, events: 0 })
  })

  it('writes neither when the database refuses the event', () => {
    const { db, ids } = seeded()
    opened.push(db)
    expect(() =>
      db.transact((tx) => {
        tx.run('INSERT INTO setting (key, value, updated_at) VALUES (?, ?, ?)', ['glass', 'true', T0])
        appendEvent(db.raw, ids.session, 3, null) // a gap: the log refuses it
        return ok(undefined)
      }),
    ).toThrow(/next number/)
    expect(rows(db)).toEqual({ settings: 0, events: 0 })
  })

  it('refuses a write from a Tx kept after its transaction ended', () => {
    const { db } = seeded()
    opened.push(db)
    let kept: Tx | undefined
    db.transact((tx) => {
      kept = tx
      return ok(undefined)
    })
    expect(() =>
      kept!.run('INSERT INTO setting (key, value, updated_at) VALUES (?, ?, ?)', ['late', 'true', T0]),
    ).toThrow(/has ended/)
    expect(rows(db)).toEqual({ settings: 0, events: 0 })
  })

  it('runs after-commit work once the transaction has committed, and never after a rollback', async () => {
    const { db } = seeded()
    const ran: string[] = []
    db.transact((tx) => {
      tx.afterCommit(() => ran.push('committed'))
      expect(ran).toEqual([]) // not while the transaction is still open
      return ok(undefined)
    })
    db.transact((tx) => {
      tx.afterCommit(() => ran.push('rolled back'))
      return err('no')
    })
    expect(() =>
      db.transact((tx) => {
        tx.afterCommit(() => ran.push('threw'))
        throw new Error('bug')
      }),
    ).toThrow('bug')
    await Promise.resolve()
    expect(ran).toEqual(['committed'])
  })

  it('cannot be nested', () => {
    const { db } = seeded()
    opened.push(db)
    expect(() => db.transact(() => db.transact(() => ok(1)))).toThrow(/inside a transaction/)
    expect(db.raw.isTransaction).toBe(false)
  })
})

describe('read', () => {
  it("can't write, even with SQL that would", () => {
    const { db } = seeded()
    opened.push(db)
    expect(() =>
      db.read((r) => r.get(`INSERT INTO setting (key, value, updated_at) VALUES ('x', 'true', 0) RETURNING key`)),
    ).toThrow(/readonly/)
    // and writing works again afterwards
    expect(
      db.transact((tx) => ok(tx.run(`INSERT INTO setting (key, value, updated_at) VALUES ('x', 'true', 0)`).changes)),
    ).toEqual(ok(1))
  })
})
