// schema.ts (Drizzle) is generated from the migrations and must be current; Drizzle reads the real tables through it.

import { readFileSync } from 'node:fs'
import { eq } from 'drizzle-orm'
import { drizzle } from 'drizzle-orm/node-sqlite'
import { expect, it } from 'vitest'
import { openDatabase } from './db.ts'
import { seeded } from './fixtures.ts'
import { renderSchema } from './render-schema.ts'
import { lease, session, workOrder } from './schema.ts'

it('is current with the migrations (run `npm run db:schema` if this fails)', () => {
  const db = openDatabase(':memory:')
  const fresh = renderSchema(db.raw)
  db.close()
  expect(readFileSync(new URL('./schema.ts', import.meta.url), 'utf8')).toBe(fresh)
})

it('lets Drizzle read the tables with their types', async () => {
  const { db, ids } = seeded()
  const orm = drizzle({ client: db.raw })
  const [row] = await orm
    .select({ ref: workOrder.ref, mode: lease.mode, state: session.state })
    .from(session)
    .innerJoin(lease, eq(lease.id, session.leaseId))
    .innerJoin(workOrder, eq(workOrder.moduleId, lease.moduleId))
    .where(eq(session.id, ids.session))
  expect(row).toEqual({ ref: 'M4', mode: 'pair', state: 'active' })
  db.close()
})
