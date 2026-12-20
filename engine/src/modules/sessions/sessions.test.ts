// A session's life, the command ledger and the blob store, each ending with the replay check: the session tables
// rebuilt from the log alone must equal the live ones.

import { describe, expect, it } from 'vitest'
import { agentRun, agentProfile, insert, T0 } from '../../db/fixtures.ts'
import { err, ok } from '../../kernel/result.ts'
import { expectReplayMatches } from '../replay-check.ts'
import {
  append,
  currentSession,
  endSession,
  getSession,
  issue,
  logPage,
  markLost,
  markSent,
  pruneBlob,
  putBlob,
  readBlob,
  resumeSession,
  settle,
  startSession,
  unsettled,
} from './index.ts'
import { inTx, setup, unwrap } from './test-setup.ts'

describe("a session's life", () => {
  it('starts active, with session.started as event 0', () => {
    const t = setup()
    const session = unwrap(startSession(t.ctx, { leaseId: t.ids.lease, roomId: t.ids.room, baseCommit: 'abc1234' }))
    const [started] = unwrap(logPage(t.ctx, session.id)).events
    expect(session).toMatchObject({ state: 'active', eventCount: 1, headHash: started!.hash, startedAt: started!.at })
    expect(started).toMatchObject({
      seq: 0,
      type: 'session.started',
      actor: 'engine',
      payload: { leaseId: t.ids.lease, roomId: t.ids.room, baseCommit: 'abc1234' },
    })
    expectReplayMatches(t.db)
  })

  it('refuses a bad start, and writes nothing', () => {
    const t = setup()
    const started = startSession(t.ctx, { leaseId: t.ids.lease, roomId: t.ids.room, baseCommit: 'not a commit' })
    expect(started).toMatchObject({ ok: false, error: { code: 'BAD_INPUT' } })
    expect(t.raw.prepare('SELECT count(*) AS n FROM session').get()).toEqual({ n: 0 })
  })

  it('resumes, saying why, and ends once', () => {
    const t = setup()
    const sessionId = t.start()
    t.say(sessionId, 'working')
    expect(unwrap(resumeSession(t.ctx, sessionId, 'engine_restarted')).eventCount).toBe(3)
    t.clock.advance(60_000)
    const ended = unwrap(endSession(t.ctx, sessionId, 'handed_back'))
    const last = unwrap(logPage(t.ctx, sessionId)).events.at(-1)!
    expect(last).toMatchObject({ type: 'session.ended', payload: { state: 'handed_back' } })
    expect(ended).toMatchObject({ state: 'handed_back', endedAt: last.at })
    expect(endSession(t.ctx, sessionId, 'closed')).toMatchObject({ ok: false, error: { code: 'SESSION_ENDED' } })
    expect(resumeSession(t.ctx, sessionId, 'engine_restarted')).toMatchObject({
      ok: false,
      error: { code: 'SESSION_NOT_ACTIVE' },
    })
    expectReplayMatches(t.db)
  })

  it('knows the session being worked in now', () => {
    const t = setup()
    expect(currentSession(t.ctx)).toBeNull()
    const first = t.start()
    expect(currentSession(t.ctx)?.id).toBe(first)
    unwrap(endSession(t.ctx, first, 'closed'))
    expect(currentSession(t.ctx)).toBeNull()
    t.clock.advance(1000)
    const second = t.start()
    expect(currentSession(t.ctx)?.id).toBe(second)
    expect(getSession(t.ctx, 'nope')).toMatchObject({ ok: false, error: { code: 'NOT_FOUND' } })
  })

  it('opens one session at a time on a lease, and in a room', () => {
    const t = setup()
    const first = t.start()
    const again = startSession(t.ctx, { leaseId: t.ids.lease, roomId: t.ids.room, baseCommit: 'abc1234' })
    expect(again).toMatchObject({ ok: false, error: { code: 'SESSION_ALREADY_OPEN', details: { sessionId: first } } })
    // another room on the same lease, or a lost lease waiting to come back, is still that lease's session
    const otherRoom = t.newId()
    insert(t.raw, 'room', {
      id: otherRoom,
      kind: 'local',
      worktree_path: '/tmp/demo-2',
      egress: 'audit_only',
      state: 'ready',
      created_at: T0,
    })
    t.raw.prepare(`UPDATE session SET state = 'lease_lost' WHERE id = ?`).run(first)
    expect(startSession(t.ctx, { leaseId: t.ids.lease, roomId: otherRoom, baseCommit: 'abc1234' })).toMatchObject({
      ok: false,
      error: { code: 'SESSION_ALREADY_OPEN' },
    })
    unwrap(endSession(t.ctx, first, 'closed'))
    expect(startSession(t.ctx, { leaseId: t.ids.lease, roomId: otherRoom, baseCommit: 'abc1234' })).toMatchObject({
      ok: true,
    })
  })

  it('answers bad input with an error, never an exception', () => {
    const t = setup()
    expect(startSession(t.ctx, { leaseId: 'no-such-lease', roomId: t.ids.room, baseCommit: 'abc1234' })).toMatchObject({
      ok: false,
      error: { code: 'NOT_FOUND' },
    })
    const sessionId = t.start()
    expect(resumeSession(t.ctx, sessionId, 'crashed' as never)).toMatchObject({
      ok: false,
      error: { code: 'BAD_INPUT' },
    })
    expect(endSession(t.ctx, sessionId, 'abandoned' as never)).toMatchObject({
      ok: false,
      error: { code: 'BAD_INPUT' },
    })
    expect(unwrap(getSession(t.ctx, sessionId))).toMatchObject({ state: 'active', eventCount: 1 })
  })

  it('pages through the log', () => {
    const t = setup()
    const sessionId = t.start()
    for (let i = 1; i <= 6; i++) t.say(sessionId, `m${i}`)
    const first = unwrap(logPage(t.ctx, sessionId, { limit: 3 }))
    expect(first.events.map((e) => e.seq)).toEqual([0, 1, 2])
    const second = unwrap(logPage(t.ctx, sessionId, { fromSeq: first.nextSeq!, limit: 3 }))
    expect(second.events.map((e) => e.seq)).toEqual([3, 4, 5])
    const last = unwrap(logPage(t.ctx, sessionId, { fromSeq: second.nextSeq!, limit: 3 }))
    expect(last).toMatchObject({ nextSeq: null })
    expect(last.events.map((e) => e.seq)).toEqual([6])
  })
})

describe('the replay check', () => {
  it('rebuilds several sessions in several states from the log alone', () => {
    const t = setup()
    const a = t.start()
    t.say(a, 'one')
    unwrap(resumeSession(t.ctx, a, 'room_restarted'))
    unwrap(endSession(t.ctx, a, 'handed_back'))
    const b = t.start()
    t.say(b, 'two')
    unwrap(endSession(t.ctx, b, 'closed'))
    const c = t.start()
    // the factory module (not built yet) loses the lease: its event and its row change, together
    unwrap(
      t.ctx.db.transact((tx) => {
        const lost = append(t.ctx, tx, c, {
          type: 'lease.lost',
          actor: 'factory',
          payload: { leaseId: t.ids.lease, reason: 'expired' },
        })
        if (!lost.ok) return lost
        tx.run(`UPDATE session SET state = 'lease_lost' WHERE id = ?`, [c])
        return ok(undefined)
      }),
    )
    expect([a, b, c].map((id) => unwrap(getSession(t.ctx, id)).state)).toEqual(['handed_back', 'closed', 'lease_lost'])
    expectReplayMatches(t.db)
  })

  it('catches a row changed without its event', () => {
    const t = setup()
    const sessionId = t.start()
    t.raw.prepare(`UPDATE session SET base_commit = 'fff0000' WHERE id = ?`).run(sessionId)
    expect(() => expectReplayMatches(t.db)).toThrow(/deeply equal/)
  })

  it('catches an ending with no session.ended', () => {
    const t = setup()
    const sessionId = t.start()
    t.raw.prepare(`UPDATE session SET state = 'closed', ended_at = ? WHERE id = ?`).run(t.clock.now(), sessionId)
    expect(() => expectReplayMatches(t.db)).toThrow(/deeply equal/)
  })
})

describe('the command ledger', () => {
  /** A session with one event to issue from, and a helper to log the event a command ends with. */
  function ledger() {
    const t = setup()
    const sessionId = t.start()
    const asked = t.say(sessionId, 'please do this')
    const answered = () => t.say(sessionId, 'done').seq
    return { t, sessionId, asked, answered }
  }

  it('goes pending, sent, done, counting attempts', () => {
    const { t, sessionId, asked, answered } = ledger()
    const issued = unwrap(
      inTx(t.ctx, (tx) => issue(t.ctx, tx, { sessionId, kind: 'prompt', issuedSeq: asked.seq, idempotencyKey: 'k1' })),
    )
    expect(issued).toMatchObject({ state: 'pending', attempts: 0, issuedSeq: asked.seq, resultSeq: null })
    expect(unwrap(inTx(t.ctx, (tx) => markSent(t.ctx, tx, 'k1')))).toMatchObject({ state: 'sent', attempts: 1 })
    const resultSeq = answered()
    expect(unwrap(inTx(t.ctx, (tx) => settle(t.ctx, tx, 'k1', { state: 'done', resultSeq })))).toMatchObject({
      state: 'done',
      resultSeq,
    })
  })

  it('makes one command of a key, however often it is issued', () => {
    const { t, sessionId, asked } = ledger()
    const input = { sessionId, kind: 'prompt' as const, issuedSeq: asked.seq, idempotencyKey: 'k1' }
    const first = unwrap(inTx(t.ctx, (tx) => issue(t.ctx, tx, input)))
    const again = unwrap(inTx(t.ctx, (tx) => issue(t.ctx, tx, input)))
    expect(again).toEqual(first)
    expect(inTx(t.ctx, (tx) => issue(t.ctx, tx, { ...input, kind: 'commit' }))).toMatchObject({
      ok: false,
      error: { code: 'KEY_REUSED' },
    })
    expect(t.raw.prepare('SELECT count(*) AS n FROM command').get()).toEqual({ n: 1 })
  })

  it('after a crash: in-flight commands are lost, resent with the same key, then settled', () => {
    const { t, sessionId, asked, answered } = ledger()
    for (const key of ['k1', 'k2'])
      unwrap(
        inTx(t.ctx, (tx) => issue(t.ctx, tx, { sessionId, kind: 'prompt', issuedSeq: asked.seq, idempotencyKey: key })),
      )
    unwrap(inTx(t.ctx, (tx) => markSent(t.ctx, tx, 'k1')))
    const lost = inTx(t.ctx, (tx) => markLost(t.ctx, tx, sessionId))
    expect(lost.map((c) => [c.idempotencyKey, c.state])).toEqual([
      ['k1', 'lost'],
      ['k2', 'lost'],
    ])
    expect(t.ctx.db.read((r) => unsettled(r, sessionId)).map((c) => c.idempotencyKey)).toEqual(['k1', 'k2'])
    expect(unwrap(inTx(t.ctx, (tx) => markSent(t.ctx, tx, 'k1')))).toMatchObject({ state: 'sent', attempts: 2 })
    const resultSeq = answered()
    unwrap(inTx(t.ctx, (tx) => settle(t.ctx, tx, 'k1', { state: 'done', resultSeq })))
    unwrap(inTx(t.ctx, (tx) => settle(t.ctx, tx, 'k2', { state: 'failed', resultSeq })))
    expect(t.ctx.db.read((r) => unsettled(r, sessionId))).toEqual([])
  })

  it('settles a lost command by its real answer, arriving late, without sending it again', () => {
    const { t, sessionId, asked, answered } = ledger()
    unwrap(
      inTx(t.ctx, (tx) =>
        issue(t.ctx, tx, { sessionId, kind: 'apply_patch', issuedSeq: asked.seq, idempotencyKey: 'k1' }),
      ),
    )
    unwrap(inTx(t.ctx, (tx) => markSent(t.ctx, tx, 'k1')))
    inTx(t.ctx, (tx) => markLost(t.ctx, tx, sessionId))
    const resultSeq = answered()
    expect(unwrap(inTx(t.ctx, (tx) => settle(t.ctx, tx, 'k1', { state: 'done', resultSeq })))).toMatchObject({
      state: 'done',
      attempts: 1,
    })
  })

  it('takes a late duplicate answer as a no-op, and refuses a contradicting one', () => {
    const { t, sessionId, asked, answered } = ledger()
    unwrap(
      inTx(t.ctx, (tx) => issue(t.ctx, tx, { sessionId, kind: 'prompt', issuedSeq: asked.seq, idempotencyKey: 'k1' })),
    )
    unwrap(inTx(t.ctx, (tx) => markSent(t.ctx, tx, 'k1')))
    const resultSeq = answered()
    const done = unwrap(inTx(t.ctx, (tx) => settle(t.ctx, tx, 'k1', { state: 'done', resultSeq })))
    t.clock.advance(5000)
    expect(unwrap(inTx(t.ctx, (tx) => settle(t.ctx, tx, 'k1', { state: 'done', resultSeq })))).toEqual(done)
    expect(inTx(t.ctx, (tx) => settle(t.ctx, tx, 'k1', { state: 'failed', resultSeq }))).toMatchObject({
      ok: false,
      error: { code: 'ALREADY_SETTLED' },
    })
    expect(inTx(t.ctx, (tx) => markSent(t.ctx, tx, 'k1'))).toMatchObject({
      ok: false,
      error: { code: 'ALREADY_SETTLED' },
    })
  })

  it('refuses what makes no sense', () => {
    const { t, sessionId, asked, answered } = ledger()
    expect(inTx(t.ctx, (tx) => issue(t.ctx, tx, { sessionId, kind: 'prompt', issuedSeq: 99 }))).toMatchObject({
      ok: false,
      error: { code: 'BAD_INPUT' },
    })
    unwrap(
      inTx(t.ctx, (tx) => issue(t.ctx, tx, { sessionId, kind: 'prompt', issuedSeq: asked.seq, idempotencyKey: 'k1' })),
    )
    const resultSeq = answered()
    // done without ever being sent
    expect(inTx(t.ctx, (tx) => settle(t.ctx, tx, 'k1', { state: 'done', resultSeq }))).toMatchObject({
      ok: false,
      error: { code: 'BAD_TRANSITION' },
    })
    unwrap(inTx(t.ctx, (tx) => markSent(t.ctx, tx, 'k1')))
    // ended by an event before the one that started it, or by one that isn't there
    expect(inTx(t.ctx, (tx) => settle(t.ctx, tx, 'k1', { state: 'done', resultSeq: 0 }))).toMatchObject({
      ok: false,
      error: { code: 'BAD_INPUT' },
    })
    expect(inTx(t.ctx, (tx) => settle(t.ctx, tx, 'k1', { state: 'done', resultSeq: 99 }))).toMatchObject({
      ok: false,
      error: { code: 'BAD_INPUT' },
    })
    expect(inTx(t.ctx, (tx) => markSent(t.ctx, tx, 'nope'))).toMatchObject({ ok: false, error: { code: 'NOT_FOUND' } })
  })

  it("loses only one run's commands when that run stops", () => {
    const { t, sessionId, asked } = ledger()
    const profile = t.newId()
    agentProfile(t.raw, profile)
    const [runA, runB] = [t.newId(), t.newId()]
    agentRun(t.raw, runA, sessionId, profile)
    agentRun(t.raw, runB, sessionId, profile, 'advisor')
    unwrap(
      inTx(t.ctx, (tx) =>
        issue(t.ctx, tx, { sessionId, runId: runA, kind: 'prompt', issuedSeq: asked.seq, idempotencyKey: 'a' }),
      ),
    )
    unwrap(
      inTx(t.ctx, (tx) =>
        issue(t.ctx, tx, { sessionId, runId: runB, kind: 'prompt', issuedSeq: asked.seq, idempotencyKey: 'b' }),
      ),
    )
    expect(inTx(t.ctx, (tx) => markLost(t.ctx, tx, sessionId, runA)).map((c) => c.idempotencyKey)).toEqual(['a'])
    expect(t.ctx.db.read((r) => unsettled(r, sessionId, runB))).toMatchObject([
      { idempotencyKey: 'b', state: 'pending' },
    ])
  })

  it('keeps nothing from a transaction that rolled back', () => {
    const { t, sessionId, asked } = ledger()
    t.ctx.db.transact((tx) => {
      unwrap(issue(t.ctx, tx, { sessionId, kind: 'prompt', issuedSeq: asked.seq, idempotencyKey: 'k1' }))
      return err('no')
    })
    expect(t.ctx.db.read((r) => unsettled(r, sessionId))).toEqual([])
  })
})

describe('the blob store', () => {
  const bytes = (text: string) => new TextEncoder().encode(text)

  it('stores the same content once, however often it is put', () => {
    const t = setup()
    const first = inTx(t.ctx, (tx) => putBlob(t.ctx, tx, bytes('--- a/refunds.ts\n+++ b/refunds.ts\n'), 'text/x-diff'))
    t.clock.advance(1000)
    const again = inTx(t.ctx, (tx) => putBlob(t.ctx, tx, bytes('--- a/refunds.ts\n+++ b/refunds.ts\n'), 'text/x-diff'))
    expect(again).toEqual(first)
    expect(t.raw.prepare('SELECT count(*) AS n, last_used_at - created_at AS used FROM blob').get()).toEqual({
      n: 1,
      used: 1000,
    })
    expect(t.ctx.db.read((r) => readBlob(r, first.sha256))).toEqual({
      state: 'present',
      bytes: bytes('--- a/refunds.ts\n+++ b/refunds.ts\n'),
      mediaType: 'text/x-diff',
      size: first.size,
    })
  })

  it('keeps the hash when the bytes are pruned, and takes them back when the same content comes again', () => {
    const t = setup()
    const blob = inTx(t.ctx, (tx) => putBlob(t.ctx, tx, bytes('test output'), 'text/plain'))
    inTx(t.ctx, (tx) => pruneBlob(t.ctx, tx, blob.sha256))
    expect(t.ctx.db.read((r) => readBlob(r, blob.sha256))).toEqual({
      state: 'pruned',
      mediaType: 'text/plain',
      size: 11,
    })
    inTx(t.ctx, (tx) => putBlob(t.ctx, tx, bytes('test output'), 'text/plain'))
    expect(t.ctx.db.read((r) => readBlob(r, blob.sha256))).toMatchObject({ state: 'present' })
    expect(t.ctx.db.read((r) => readBlob(r, 'f'.repeat(64)))).toEqual({ state: 'missing' })
  })

  it('refuses to delete a blob', () => {
    const t = setup()
    const blob = inTx(t.ctx, (tx) => putBlob(t.ctx, tx, bytes('x'), 'text/plain'))
    expect(() => t.raw.prepare('DELETE FROM blob WHERE sha256 = ?').run(blob.sha256)).toThrow(/nothing is deleted/)
  })
})
