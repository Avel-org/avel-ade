// What every service function gets: the database, the clock, the id maker and the bus. Built once per engine; tests
// build their own with a test clock and an in-memory database.

import type { Db } from '../db/db.ts'
import type { Bus } from './bus.ts'
import type { Clock } from './clock.ts'
import type { IdMaker } from './ids.ts'

export type Ctx = {
  readonly db: Db
  readonly clock: Clock
  readonly newId: IdMaker
  readonly bus: Bus
}
