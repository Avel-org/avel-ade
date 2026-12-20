// Rebuilds the tables the log describes, from the log alone, into a fresh database, so they can be compared with the
// live ones. Rows are the current state and the log is the history: if the two disagree, a module changed a row
// without writing the event, or wrote something the event doesn't carry.
//
// How: a fresh database at the same schema. Every event is replayed in the order it was appended (each projection
// writes its rows, then the event goes in, so the log's own triggers keep each session's head). Then every table the
// log doesn't describe is copied as it is. Last, the foreign keys are checked.

import { openDatabase, type Db } from '../db/db.ts'
import { ok } from '../kernel/result.ts'
import { PROJECTIONS } from './projections.ts'
import type { Projection, StoredEvent } from './sessions/index.ts'

type Row = Record<string, unknown>

/** Tables in the order the schema creates them, which is an order their foreign keys and triggers accept. */
function tables(db: Db): string[] {
  return db.read((r) =>
    r
      .all<{ name: string }>(
        `SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY rowid`,
      )
      .map((row) => row.name),
  )
}

const quote = (name: string) => `"${name.replaceAll('"', '""')}"`

export function rebuildFromLog(live: Db, projections: readonly Projection[] = PROJECTIONS): Db {
  const projected = new Set(projections.flatMap((p) => p.tables))
  const fresh = openDatabase(':memory:')
  const events = live.read((r) =>
    r.all<Row & { payload: string }>('SELECT * FROM event ORDER BY rowid').map((row) => ({ row, event: toEvent(row) })),
  )
  fresh.raw.exec('PRAGMA foreign_keys = OFF')
  fresh.transact((tx) => {
    for (const { row, event } of events) {
      for (const projection of projections) projection.apply(tx, event)
      insertRow(tx.run, 'event', row)
    }
    for (const table of tables(live)) {
      if (table === 'event' || projected.has(table)) continue
      for (const row of live.read((r) => r.all<Row>(`SELECT * FROM ${quote(table)}`))) insertRow(tx.run, table, row)
    }
    return ok(undefined)
  })
  fresh.raw.exec('PRAGMA foreign_keys = ON')
  const broken = fresh.read((r) => r.all('PRAGMA foreign_key_check'))
  if (broken.length > 0) throw new Error(`The rebuilt database breaks its foreign keys: ${JSON.stringify(broken)}`)
  return fresh
}

function insertRow(run: Parameters<Parameters<Db['transact']>[0]>[0]['run'], table: string, row: Row) {
  const columns = Object.keys(row)
  run(
    `INSERT INTO ${quote(table)} (${columns.map(quote).join(', ')}) VALUES (${columns.map(() => '?').join(', ')})`,
    columns.map((c) => row[c]) as never,
  )
}

function toEvent(row: Row & { payload: string }): StoredEvent {
  return {
    sessionId: String(row.session_id),
    seq: Number(row.seq),
    id: String(row.id),
    type: row.type as StoredEvent['type'],
    actor: row.actor as StoredEvent['actor'],
    prev: (row.prev as string | null) ?? null,
    hash: String(row.hash),
    payload: JSON.parse(row.payload) as Record<string, unknown>,
    at: Number(row.at),
  }
}

/** Every projected table's rows, in a stable order, for comparing a live database with its rebuild. */
export function projectedRows(db: Db, projections: readonly Projection[] = PROJECTIONS): Record<string, Row[]> {
  const out: Record<string, Row[]> = {}
  for (const table of projections.flatMap((p) => p.tables)) {
    const columns = db.read((r) => r.all<{ name: string }>(`SELECT name FROM pragma_table_info(?)`, [table]))
    const order = columns.map((c) => quote(c.name)).join(', ')
    out[table] = db.read((r) => r.all<Row>(`SELECT * FROM ${quote(table)} ORDER BY ${order}`))
  }
  return out
}
