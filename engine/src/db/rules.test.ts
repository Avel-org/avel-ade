// Each rule the database enforces refuses what it should (docs/database.md §4 and §6).

import { describe, expect, it } from 'vitest'
import { agentProfile, agentRun, appendEvent, insert, lease, seeded, sha, T0, workOrder } from './fixtures.ts'

describe('the event log', () => {
  it('takes events numbered from 0 with each one chained to the last, and keeps the session head', () => {
    const { raw, ids } = seeded()
    const h0 = appendEvent(raw, ids.session, 0, null)
    const h1 = appendEvent(raw, ids.session, 1, h0)
    expect(raw.prepare('SELECT event_count, head_hash FROM session WHERE id = ?').get(ids.session)).toEqual({
      event_count: 2,
      head_hash: h1,
    })
  })

  it('refuses a gap in seq', () => {
    const { raw, ids } = seeded()
    const h0 = appendEvent(raw, ids.session, 0, null)
    // both the numbering and the chain refuse this; SQLite runs the chain check first
    expect(() => appendEvent(raw, ids.session, 2, h0)).toThrow(/^event: /)
  })

  it('refuses a seq that is already taken', () => {
    const { raw, ids } = seeded()
    appendEvent(raw, ids.session, 0, null)
    expect(() => appendEvent(raw, ids.session, 0, null, 'second-start')).toThrow(/next number in its session/)
  })

  it('refuses a prev that is not the hash of the event before', () => {
    const { raw, ids } = seeded()
    appendEvent(raw, ids.session, 0, null)
    expect(() => appendEvent(raw, ids.session, 1, sha('not the last event'))).toThrow(/prev must be the hash/)
  })

  it('refuses any edit to an event', () => {
    const { raw, ids } = seeded()
    appendEvent(raw, ids.session, 0, null)
    expect(() => raw.prepare(`UPDATE event SET payload = '{"x":1}' WHERE session_id = ?`).run(ids.session)).toThrow(
      /append-only/,
    )
  })

  it('refuses moving the session head by hand', () => {
    const { raw, ids } = seeded()
    appendEvent(raw, ids.session, 0, null)
    expect(() => raw.prepare('UPDATE session SET event_count = 5 WHERE id = ?').run(ids.session)).toThrow(
      /follow the log/,
    )
  })
})

describe('one of a kind', () => {
  it('refuses a second active lease on a module', () => {
    const { raw, ids, newId } = seeded()
    expect(() => insert(raw, 'lease', lease(newId(), ids.module, ids.user))).toThrow(/UNIQUE/)
    // an ended lease beside the active one is fine
    insert(raw, 'lease', lease(newId(), ids.module, ids.user, 'released'))
  })

  it('refuses a second live driver in a session', () => {
    const { raw, ids, newId } = seeded()
    const profile = newId()
    agentProfile(raw, profile)
    agentRun(raw, newId(), ids.session, profile, 'driver')
    expect(() => agentRun(raw, newId(), ids.session, profile, 'driver')).toThrow(/UNIQUE/)
    // an advisor beside the driver is fine
    agentRun(raw, newId(), ids.session, profile, 'advisor')
  })
})

describe('across tables', () => {
  function checkRun(
    raw: ReturnType<typeof seeded>['raw'],
    id: string,
    sessionId: string,
    treeHash: string,
    passed: number,
  ) {
    insert(raw, 'check_run', {
      id,
      session_id: sessionId,
      tree_hash: treeHash,
      trigger: 'person',
      state: 'done',
      passed,
      started_at: T0,
      finished_at: T0 + 1,
    })
  }
  const handBack = (id: string, sessionId: string, checkRunId: string, treeHash: string) => ({
    id,
    session_id: sessionId,
    check_run_id: checkRunId,
    base_commit: 'abc1234',
    commit_sha: 'def5678',
    tree_hash: treeHash,
    diff_sha256: sha('diff'),
    work_order_version: 1,
    event_count: 1,
    event_log_head: sha('head'),
    state: 'confirmed',
  })

  it('takes a hand back only after a passing pre-flight on the same code', () => {
    const { raw, ids, newId } = seeded()
    const tree = sha('tree')
    const failing = newId()
    const passing = newId()
    checkRun(raw, failing, ids.session, tree, 0)
    checkRun(raw, passing, ids.session, tree, 1)

    expect(() => insert(raw, 'hand_back', handBack(newId(), ids.session, failing, tree))).toThrow(/passing pre-flight/)
    expect(() => insert(raw, 'hand_back', handBack(newId(), ids.session, passing, sha('other tree')))).toThrow(
      /passing pre-flight/,
    )
    insert(raw, 'hand_back', handBack(newId(), ids.session, passing, tree))
  })

  it('answers a boundary attempt once', () => {
    const { raw, ids, newId } = seeded()
    const profile = newId()
    const run = newId()
    const attempt = newId()
    agentProfile(raw, profile)
    agentRun(raw, run, ids.session, profile)
    insert(raw, 'boundary_attempt', {
      id: attempt,
      run_id: run,
      path: 'src/other.ts',
      op: 'read',
      reason: 'demo',
      refused_at: T0,
    })
    const answer = (value: string) =>
      raw
        .prepare('UPDATE boundary_attempt SET answer = ?, answered_by_id = ?, answered_at = ? WHERE id = ?')
        .run(value, ids.user, T0 + 1, attempt)
    answer('opened')
    expect(() => answer('kept')).toThrow(/already answered/)
  })

  it('never reopens a resolved suggestion', () => {
    const { raw, ids, newId } = seeded()
    const profile = newId()
    const run = newId()
    const suggestion = newId()
    agentProfile(raw, profile)
    agentRun(raw, run, ids.session, profile)
    const patch = Buffer.from('--- a\n+++ b\n')
    insert(raw, 'blob', {
      sha256: sha('patch'),
      size: patch.length,
      media_type: 'text/x-diff',
      bytes: patch,
      created_at: T0,
      last_used_at: T0,
    })
    insert(raw, 'suggestion', {
      id: suggestion,
      run_id: run,
      path: 'src/refunds.ts',
      reason: 'demo',
      patch_sha256: sha('patch'),
      base_sha256: sha('base'),
      added: 1,
      removed: 1,
      state: 'rejected',
      resolved_by_id: ids.user,
      created_at: T0,
      resolved_at: T0 + 1,
      row_version: 2,
    })
    expect(() =>
      raw
        .prepare(`UPDATE suggestion SET state = 'open', resolved_by_id = NULL, resolved_at = NULL WHERE id = ?`)
        .run(suggestion),
    ).toThrow(/stays resolved/)
  })

  it('stores a receipt exactly as the factory sent it', () => {
    const { raw, ids, newId } = seeded()
    const receipt = newId()
    insert(raw, 'receipt_key', {
      key_id: 'demo-key',
      alg: 'Ed25519',
      spki: 'demo-public-key',
      not_before: T0,
      fetched_at: T0,
    })
    insert(raw, 'receipt', {
      id: receipt,
      module_id: ids.module,
      lease_id: ids.lease,
      driven_by_id: ids.user,
      key_id: 'demo-key',
      commit_sha: 'def5678',
      verdict: 'failed',
      trust: 'sealed',
      mode: 'pair',
      event_log_head: sha('head'),
      event_count: 1,
      locked_passed: 3,
      locked_total: 4,
      hidden_passed: 2,
      hidden_failed: 1,
      refused_writes: 0,
      digest: sha('body'),
      signature: 'c2lnbmF0dXJl',
      signed_body: '{}',
      created_at: T0,
      fetched_at: T0,
    })
    expect(() => raw.prepare(`UPDATE receipt SET verdict = 'verified' WHERE id = ?`).run(receipt)).toThrow(
      /exactly as the factory sent it/,
    )
  })

  it('refuses a verified receipt that has a failed hidden test', () => {
    const { raw, ids, newId } = seeded()
    insert(raw, 'receipt_key', {
      key_id: 'demo-key',
      alg: 'Ed25519',
      spki: 'demo-public-key',
      not_before: T0,
      fetched_at: T0,
    })
    expect(() =>
      insert(raw, 'receipt', {
        id: newId(),
        module_id: ids.module,
        lease_id: ids.lease,
        driven_by_id: ids.user,
        key_id: 'demo-key',
        commit_sha: 'def5678',
        verdict: 'verified',
        trust: 'sealed',
        mode: 'pair',
        event_log_head: sha('head'),
        event_count: 1,
        locked_passed: 4,
        locked_total: 4,
        hidden_passed: 2,
        hidden_failed: 1,
        refused_writes: 0,
        digest: sha('body'),
        signature: 'c2lnbmF0dXJl',
        signed_body: '{}',
        created_at: T0,
        fetched_at: T0,
      }),
    ).toThrow(/CHECK/)
  })
})

describe('nothing is deleted', () => {
  it('has a no-delete trigger on every table', () => {
    const { raw } = seeded()
    const tables = raw
      .prepare("SELECT name FROM sqlite_schema WHERE type = 'table' AND name NOT LIKE 'sqlite_%'")
      .all() as { name: string }[]
    const triggers = new Set(
      (raw.prepare("SELECT name FROM sqlite_schema WHERE type = 'trigger'").all() as { name: string }[]).map(
        (t) => t.name,
      ),
    )
    expect(tables).toHaveLength(34)
    expect(tables.filter((t) => !triggers.has(`${t.name}_no_delete`))).toEqual([])
  })

  it('refuses deleting a row', () => {
    const { raw, ids } = seeded()
    appendEvent(raw, ids.session, 0, null)
    for (const [table, key] of [
      ['event', 'session_id'],
      ['session', 'id'],
      ['lease', 'id'],
      ['org', 'id'],
    ] as const) {
      const id = table === 'org' ? ids.org : table === 'lease' ? ids.lease : ids.session
      expect(() => raw.prepare(`DELETE FROM ${table} WHERE ${key} = ?`).run(id)).toThrow(/nothing is deleted/)
    }
  })
})

describe('found in review', () => {
  it('refuses INSERT OR REPLACE, which would delete the row it replaces', () => {
    const { raw, ids } = seeded()
    insert(raw, 'setting', { key: 'theme', value: '"signal-dark"', updated_at: T0 })
    const h0 = appendEvent(raw, ids.session, 0, null)
    expect(() =>
      raw.prepare(`INSERT OR REPLACE INTO setting (key, value, updated_at) VALUES ('theme', '"light"', 1)`).run(),
    ).toThrow(/nothing is deleted/)
    expect(() =>
      raw
        .prepare(
          `INSERT OR REPLACE INTO event (session_id, seq, id, type, actor, prev, hash, payload, at)
           VALUES (?, 0, 'swapped', 'session.started', 'engine', NULL, ?, '{}', 0)`,
        )
        .run(ids.session, sha('swapped')),
    ).toThrow(/^event: |nothing is deleted/)
    expect(raw.prepare('SELECT hash FROM event WHERE session_id = ?').all(ids.session)).toEqual([{ hash: h0 }])
  })

  it('refuses a new session that claims events its log does not have', () => {
    const { raw, ids, newId } = seeded()
    const claim = { lease_id: ids.lease, room_id: ids.room, base_commit: 'abc1234', state: 'active', started_at: T0 }
    expect(() => insert(raw, 'session', { id: newId(), ...claim, event_count: 7, head_hash: sha('made up') })).toThrow(
      /starts with no events/,
    )
  })

  it('keeps the passing pre-flight rule when a hand back is changed later', () => {
    const { raw, ids, newId } = seeded()
    const tree = sha('tree')
    const run = newId()
    const handBackId = newId()
    insert(raw, 'check_run', {
      id: run,
      session_id: ids.session,
      tree_hash: tree,
      trigger: 'person',
      state: 'done',
      passed: 1,
      started_at: T0,
      finished_at: T0 + 1,
    })
    insert(raw, 'hand_back', {
      id: handBackId,
      session_id: ids.session,
      check_run_id: run,
      base_commit: 'abc1234',
      commit_sha: 'def5678',
      tree_hash: tree,
      diff_sha256: sha('diff'),
      work_order_version: 1,
      event_count: 1,
      event_log_head: sha('head'),
      state: 'confirmed',
    })
    expect(() =>
      raw.prepare('UPDATE hand_back SET tree_hash = ? WHERE id = ?').run(sha('other tree'), handBackId),
    ).toThrow(/passing pre-flight/)
  })

  it('lets two missions each have an M4 with a test called M4-s1', () => {
    const { raw, ids, newId } = seeded()
    const otherModule = newId()
    insert(raw, 'work_order', workOrder(otherModule, ids.mission))
    const test = (moduleId: string) => ({
      module_id: moduleId,
      id: 'M4-s1',
      text: 'Refunds over the limit are refused',
      path: 'tests/refunds.spec.ts',
    })
    insert(raw, 'acceptance_test', test(ids.module))
    insert(raw, 'acceptance_test', test(otherModule))
    expect(() => insert(raw, 'acceptance_test', test(ids.module))).toThrow(/UNIQUE/)
  })
})
