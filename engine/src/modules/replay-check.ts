// For tests: the replay check, to run at the end of any module's tests that wrote through the log.

import { expect } from 'vitest'
import type { Db } from '../db/db.ts'
import { projectedRows, rebuildFromLog } from './replay.ts'

/** Rebuilds the projected tables from the log and expects them to equal the live ones, row for row. */
export function expectReplayMatches(live: Db) {
  const rebuilt = rebuildFromLog(live)
  try {
    expect(projectedRows(rebuilt)).toEqual(projectedRows(live))
  } finally {
    rebuilt.close()
  }
}
