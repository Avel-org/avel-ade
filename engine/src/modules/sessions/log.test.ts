// The event log: append, the chain check, several writers at once, and live events that resume without a gap.

import { spawn } from 'node:child_process'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { err } from '../../kernel/result.ts'
import { getEventListeners } from 'node:events'
import {
  append,
  checkChain,
  endSession,
  eventHash,
  logPage,
  resumeSession,
  subscribe,
  type StoredEvent,
} from './index.ts'
import { setup, unwrap } from './test-setup.ts'

describe('appending', () => {
  it('numbers events from 0 with no gaps, each pointing at the hash of the one before', () => {
    const t = setup()
    const sessionId = t.start()
    const said = [t.say(sessionId, 'one'), t.say(sessionId, 'two')]
    const { events } = unwrap(logPage(t.ctx, sessionId))
    expect(events.map((e) => [e.seq, e.type])).toEqual([
      [0, 'session.started'],
      [1, 'agent.message'],
      [2, 'agent.message'],
    ])
    expect(events[0]!.prev).toBeNull()
    expect(events[1]!.prev).toBe(events[0]!.hash)
    expect(events[2]!.prev).toBe(events[1]!.hash)
    expect(events.slice(1)).toEqual(said)
    expect(events.every((e) => e.hash === eventHash(e))).toBe(true)
  })

  it("keeps the session's head on the last event", () => {
    const t = setup()
    const sessionId = t.start()
    const last = t.say(sessionId, 'one')
    const row = t.raw.prepare('SELECT event_count, head_hash FROM session WHERE id = ?').get(sessionId)
    expect(row).toEqual({ event_count: 2, head_hash: last.hash })
  })

  it('writes nothing when its transaction rolls back', () => {
    const t = setup()
    const sessionId = t.start()
    t.ctx.db.transact((tx) => {
      append(t.ctx, tx, sessionId, { type: 'agent.message', actor: 'agent', payload: { text: 'never' } })
      return err('changed my mind')
    })
    expect(unwrap(logPage(t.ctx, sessionId)).events).toHaveLength(1)
    expect(t.ctx.db.read((r) => checkChain(r, sessionId))).toMatchObject({ intact: true, count: 1 })
  })

  it.each([
    ['a Date', { at: new Date(0) }],
    ["an agent's text with a lone surrogate", { from: 'agent', text: 'broken \ud800 text' }],
  ])("refuses a payload that couldn't hash the same everywhere: %s", (_, payload) => {
    const t = setup()
    const sessionId = t.start()
    const appended = t.ctx.db.transact((tx) =>
      append(t.ctx, tx, sessionId, { type: 'agent.message', actor: 'agent', payload }),
    )
    expect(appended).toMatchObject({ ok: false, error: { code: 'BAD_INPUT' } })
    expect(unwrap(logPage(t.ctx, sessionId)).events).toHaveLength(1)
  })

  it('refuses a session that has ended, but takes what follows a hand back', () => {
    const t = setup()
    const handedBack = t.start()
    unwrap(endSession(t.ctx, handedBack, 'handed_back'))
    const late = (sessionId: string, type: 'agent.message' | 'receipt.issued') =>
      t.ctx.db.transact((tx) =>
        append(t.ctx, tx, sessionId, { type, actor: type === 'agent.message' ? 'agent' : 'factory', payload: {} }),
      )
    expect(late(handedBack, 'agent.message')).toMatchObject({ ok: false, error: { code: 'SESSION_ENDED' } })
    expect(late(handedBack, 'receipt.issued')).toMatchObject({ ok: true })

    const closed = t.start()
    unwrap(endSession(t.ctx, closed, 'closed'))
    expect(late(closed, 'receipt.issued')).toMatchObject({ ok: false, error: { code: 'SESSION_ENDED' } })
    expect(late('nope', 'agent.message')).toMatchObject({ ok: false, error: { code: 'NOT_FOUND' } })
  })

  it('hashes an event to the fixed vector, worked out separately (Python json and hashlib)', () => {
    expect(
      eventHash({
        sessionId: '0193f0aa-0000-7000-8000-000000000001',
        seq: 1,
        id: '0193f0aa-0000-7000-8000-000000000002',
        type: 'agent.message',
        actor: 'agent',
        prev: 'a'.repeat(64),
        payload: {
          runId: 'r1',
          from: 'agent',
          text: 'Rounding is off by one cent. €',
          count: 3,
          ok: true,
          none: null,
          list: [1, 2, { b: 1, a: 2 }],
        },
        at: 1797681600000,
      }),
    ).toBe('ed3b4437bcf2edc69e4573dac780a4db5d93ff77c01c5def67431bcde2f16b85')
  })

  it('never gives two writers the same number, even from several processes at once', async () => {
    const path = join(mkdtempSync(join(tmpdir(), 'avel-log-')), 'engine.sqlite')
    const t = setup(path)
    const sessionId = t.start()
    const writer = fileURLToPath(new URL('../../testing/log-writer.ts', import.meta.url))
    const runs = ['a', 'b', 'c', 'd'].map(
      (name) =>
        new Promise<number | null>((resolve) =>
          spawn(process.execPath, [writer, path, sessionId, '40', name], { stdio: 'inherit' }).on('exit', resolve),
        ),
    )
    for (let i = 0; i < 40; i++) t.say(sessionId, `here ${i}`) // and this process too, meanwhile
    expect(await Promise.all(runs)).toEqual([0, 0, 0, 0])

    const report = t.ctx.db.read((r) => checkChain(r, sessionId))
    expect(report).toMatchObject({ intact: true, count: 1 + 40 * 5 })
    const texts = t.ctx.db.read((r) =>
      r.all<{ text: string }>(`SELECT json_extract(payload, '$.text') AS text FROM event WHERE seq > 0`),
    )
    expect(new Set(texts.map((row) => row.text)).size).toBe(40 * 5) // every one there, none twice
    t.db.close()
  })
})

describe('the chain check', () => {
  /** A log of ten events, then a change made behind the engine's back (as another tool on the file could). */
  function tampered(sql: string) {
    const t = setup()
    const sessionId = t.start()
    for (let i = 1; i < 10; i++) t.say(sessionId, `message ${i}`)
    t.raw.exec('DROP TRIGGER event_never_edited; DROP TRIGGER event_no_delete; DROP TRIGGER session_head_follows_log;')
    t.raw.exec(sql.replaceAll('$S', `'${sessionId}'`))
    return { t, sessionId, report: t.ctx.db.read((r) => checkChain(r, sessionId)) }
  }

  it('passes an untouched log', () => {
    expect(tampered('SELECT 1').report).toMatchObject({ intact: true, count: 10 })
  })

  it.each([
    [
      'a payload is edited',
      `UPDATE event SET payload = '{"from":"agent","text":"edited"}' WHERE session_id = $S AND seq = 4`,
      4,
      'changed',
    ],
    ['a time is edited', 'UPDATE event SET at = at + 1 WHERE session_id = $S AND seq = 4', 4, 'changed'],
    ['a type is edited', `UPDATE event SET type = 'person.edit' WHERE session_id = $S AND seq = 4`, 4, 'changed'],
    ['who did it is edited', `UPDATE event SET actor = 'person' WHERE session_id = $S AND seq = 4`, 4, 'changed'],
    ['an event is dropped', 'DELETE FROM event WHERE session_id = $S AND seq = 4', 4, 'missing'],
    ['the last event is dropped', 'DELETE FROM event WHERE session_id = $S AND seq = 9', 9, 'head_mismatch'],
    [
      'two events swap places',
      `UPDATE event SET seq = 1000 WHERE session_id = $S AND seq = 3;
       UPDATE event SET seq = 3 WHERE session_id = $S AND seq = 5;
       UPDATE event SET seq = 5 WHERE session_id = $S AND seq = 1000;`,
      3,
      'wrong_link',
    ],
    ["the session's own count is changed", 'UPDATE session SET event_count = 12 WHERE id = $S', 10, 'head_mismatch'],
  ])('names the first broken link when %s', (_, sql, seq, reason) => {
    expect(tampered(sql).report).toEqual({ intact: false, firstBrokenSeq: seq, reason })
  })

  it("catches an edit even when its hash was redone: the next event's link gives it away", () => {
    const { t, sessionId } = tampered('SELECT 1')
    const event = unwrap(logPage(t.ctx, sessionId, { fromSeq: 4, limit: 1 })).events[0]!
    const forged = { ...event, payload: { from: 'agent', text: 'forged' } }
    t.raw
      .prepare('UPDATE event SET payload = ?, hash = ? WHERE session_id = ? AND seq = 4')
      .run(JSON.stringify(forged.payload), eventHash(forged), sessionId)
    expect(t.ctx.db.read((r) => checkChain(r, sessionId))).toEqual({
      intact: false,
      firstBrokenSeq: 5,
      reason: 'wrong_link',
    })
  })

  it('is run when a session is resumed: a broken log is named, and nothing more is written to it', () => {
    const { t, sessionId } = tampered('DELETE FROM event WHERE session_id = $S AND seq = 4')
    const resumed = resumeSession(t.ctx, sessionId, 'engine_restarted')
    expect(resumed).toMatchObject({
      ok: false,
      error: { code: 'LOG_BROKEN', details: { firstBrokenSeq: 4, reason: 'missing' } },
    })
    expect(unwrap(logPage(t.ctx, sessionId)).events).toHaveLength(9)
  })
})

/** Takes `n` events from a live stream, or fails after two seconds. */
async function take(stream: AsyncIterator<StoredEvent>, n: number): Promise<StoredEvent[]> {
  const out: StoredEvent[] = []
  while (out.length < n) {
    const next = await Promise.race([
      stream.next(),
      new Promise<never>((_, reject) => setTimeout(() => reject(new Error(`Got ${out.length} of ${n} events`)), 2000)),
    ])
    if (next.done) break
    out.push(next.value)
  }
  return out
}

describe('live events', () => {
  it('sends what the log has, then each new event once it commits', async () => {
    const t = setup()
    const sessionId = t.start()
    t.say(sessionId, 'before')
    const controller = new AbortController()
    const stream = unwrap(subscribe(t.ctx, sessionId, { fromSeq: 0, signal: controller.signal }))[
      Symbol.asyncIterator
    ]()
    expect((await take(stream, 2)).map((e) => e.seq)).toEqual([0, 1])

    const next = take(stream, 2)
    t.ctx.db.transact((tx) => {
      append(t.ctx, tx, sessionId, { type: 'agent.message', actor: 'agent', payload: { text: 'rolled back' } })
      return err('no')
    })
    t.say(sessionId, 'after one')
    t.say(sessionId, 'after two')
    expect((await next).map((e) => e.payload.text)).toEqual(['after one', 'after two'])
    controller.abort()
    expect(await stream.next()).toMatchObject({ done: true })
  })

  it('resumes after a drop from the next seq, with no gap and no repeat', async () => {
    const t = setup()
    const sessionId = t.start()
    for (let i = 1; i <= 5; i++) t.say(sessionId, `m${i}`)

    const first = new AbortController()
    const seen = await take(
      unwrap(subscribe(t.ctx, sessionId, { fromSeq: 0, signal: first.signal, pageSize: 2 }))[Symbol.asyncIterator](),
      4,
    )
    first.abort() // the UI drops here, having seen 0 to 3

    for (let i = 6; i <= 8; i++) t.say(sessionId, `m${i}`) // while it's away
    const second = new AbortController()
    const resumed = unwrap(
      subscribe(t.ctx, sessionId, { fromSeq: seen.at(-1)!.seq + 1, signal: second.signal, pageSize: 2 }),
    )[Symbol.asyncIterator]()
    const rest = take(resumed, 6)
    t.say(sessionId, 'm9') // and after it's back
    const all = [...seen, ...(await rest)]
    second.abort()
    expect(all.map((e) => e.seq)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9])
  })

  it('lets go of what it held each time it woke, however long it runs', async () => {
    const t = setup()
    const sessionId = t.start()
    const controller = new AbortController()
    const stream = unwrap(subscribe(t.ctx, sessionId, { fromSeq: 0, signal: controller.signal }))[
      Symbol.asyncIterator
    ]()
    await take(stream, 1)
    for (let i = 1; i <= 50; i++) {
      const next = take(stream, 1)
      t.say(sessionId, `m${i}`)
      await next
    }
    expect(getEventListeners(controller.signal, 'abort').length).toBeLessThanOrEqual(1)
    controller.abort()
  })

  it('needs a seq to start from, and a session that exists', () => {
    const t = setup()
    const sessionId = t.start()
    expect(subscribe(t.ctx, sessionId, { fromSeq: -1 })).toMatchObject({ ok: false, error: { code: 'BAD_INPUT' } })
    expect(subscribe(t.ctx, 'nope', { fromSeq: 0 })).toMatchObject({ ok: false, error: { code: 'NOT_FOUND' } })
  })
})
