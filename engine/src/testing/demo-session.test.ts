// The demo session is a real log: its chain checks, it's the current session, and replaying it rebuilds the rows.
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, expect, it } from 'vitest'
import { openDatabase } from '../db/db.ts'
import { expectReplayMatches } from '../modules/replay-check.ts'
import { checkChain } from '../modules/sessions/index.ts'
import { seedDemoSession } from './demo-session.ts'

const dirs: string[] = []
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})

it('writes a demo session whose log checks and replays', () => {
  const dir = mkdtempSync(join(tmpdir(), 'avel-demo-'))
  dirs.push(dir)
  const path = join(dir, 'engine.sqlite')
  const { sessionId, events } = seedDemoSession(path)

  const db = openDatabase(path)
  try {
    expect(db.read((r) => checkChain(r, sessionId))).toMatchObject({ intact: true, count: events })
    expect(db.read((r) => r.get('SELECT id, state FROM session'))).toEqual({ id: sessionId, state: 'active' })
    const types = db.read((r) => r.all<{ type: string }>('SELECT type FROM event ORDER BY seq')).map((e) => e.type)
    expect(types[0]).toBe('session.started')
    expect(types).toContain('suggestion.proposed')
    expectReplayMatches(db)
  } finally {
    db.close()
  }
})
