// What every service function gets: the database, the clock, the id maker and the bus. Built once per engine; tests
// build their own with a test clock and an in-memory database.

import type { Db } from '../db/db.ts'
import { createBus, type Bus } from './bus.ts'
import type { Clock } from './clock.ts'
import { idMaker, type IdMaker } from './ids.ts'

export type Ctx = {
  readonly db: Db
  readonly clock: Clock
  readonly newId: IdMaker
  readonly bus: Bus
}

/** A Ctx for a database and a clock, with ids from that clock and a new bus. */
export const createCtx = (db: Db, clock: Clock): Ctx => ({ db, clock, newId: idMaker(clock), bus: createBus() })
