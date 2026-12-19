// Every CHECK list in the database equals its `as const` array in values.ts, both ways.

import { expect, it } from 'vitest'
import { openDatabase } from './db.ts'
import { checkedColumns } from './values.ts'

/** `table.column` → the values its column-level `CHECK (column IN (…))` allows, read from the live schema. */
function checkListsInSql(): Record<string, string[]> {
  const db = openDatabase(':memory:')
  const tables = db.read((r) =>
    r.all<{ name: string; sql: string }>(
      "SELECT name, sql FROM sqlite_schema WHERE type = 'table' AND name NOT LIKE 'sqlite_%'",
    ),
  )
  db.close()

  const lists: Record<string, string[]> = {}
  for (const { name, sql } of tables) {
    const body = sql.replace(/--[^\n]*/g, '').slice(sql.indexOf('(') + 1)
    // split the table body into its top-level items: column definitions and table constraints
    const items: string[] = []
    let depth = 0
    let current = ''
    for (const ch of body) {
      if (ch === '(') depth++
      if (ch === ')') depth--
      if ((ch === ',' && depth === 0) || depth < 0) {
        items.push(current)
        current = ''
        if (depth < 0) break
      } else current += ch
    }
    for (const item of items) {
      const column = /^\s*(\w+)\s+(?:TEXT|INTEGER|BLOB)\b/.exec(item)?.[1]
      if (!column) continue
      const list = new RegExp(`CHECK \\(${column} IN \\(([^)]*)\\)`).exec(item)?.[1]
      if (!list?.includes("'")) continue // numeric flags such as (0, 1) aren't value lists
      lists[`${name}.${column}`] = [...list.matchAll(/'([^']*)'/g)].map((m) => m[1]!)
    }
  }
  return lists
}

it('keeps each value list in values.ts equal to the CHECK in the SQL', () => {
  const inSql = checkListsInSql()
  expect(Object.keys(inSql).length).toBeGreaterThan(40)
  expect(Object.keys(checkedColumns).sort()).toEqual(Object.keys(inSql).sort())
  const inValues = Object.fromEntries(Object.keys(inSql).map((column) => [column, [...checkedColumns[column]!]]))
  expect(inValues).toEqual(inSql)
})
