// The rules of the sessions module: the log (append and the chain check), a session's start, resume and end, the
// command ledger, the blob store, and live events for the UI.

import type { Reader, Tx } from '../../db/db.ts'
import type { CommandKind, CommandState, EventActor, EventType } from '../../db/values.ts'
import { canonicalJson, CanonicalJsonError, sha256 } from '../../kernel/canonical-json.ts'
import type { Ctx } from '../../kernel/ctx.ts'
import type { SessionId } from '../../kernel/ids.ts'
import { appError, err, ok, type AppError, type Result } from '../../kernel/result.ts'
import { SessionEnded, SessionResumed, SessionStarted } from './events.ts'
import { toCommand, toSession, type Command, type Session } from './mappers.ts'
import * as store from './store.ts'
import type { StoredEvent } from './store.ts'

// ------------------------------------------------------------------ the log

export type EventInput = {
  readonly type: EventType
  readonly actor: EventActor
  readonly payload: Readonly<Record<string, unknown>>
}

/** What an event's hash covers: everything about it but the hash. */
export const eventHash = (event: Omit<StoredEvent, 'hash'>) =>
  sha256(
    canonicalJson({
      sessionId: event.sessionId,
      seq: event.seq,
      id: event.id,
      type: event.type,
      actor: event.actor,
      prev: event.prev,
      payload: event.payload,
      at: event.at,
    }),
  )

const busKey = (sessionId: string) => `session:${sessionId}`
const notFound = (what: string, id: string) => appError('NOT_FOUND', `No ${what} ${id}`, { details: { id } })
const badInput = (error: { message: string }) => appError('BAD_INPUT', error.message)

/** node:sqlite's code for a foreign key that points nowhere (SQLITE_CONSTRAINT_FOREIGNKEY). */
const isMissingLink = (error: unknown) =>
  typeof error === 'object' && error !== null && (error as { errcode?: number }).errcode === 787

/** What may still be logged once a session has ended: after a hand back, only what the hand back itself brings. */
const AFTER_END: Record<'handed_back' | 'closed', readonly EventType[]> = {
  handed_back: ['handback.accepted', 'receipt.issued', 'receipt.checked'],
  closed: [],
}

/**
 * Appends one event to a session's log, inside the caller's transaction, so the row it changes and the event are
 * written together or not at all: return its error from the transaction and both are rolled back. The next seq and
 * the previous hash are read inside that same transaction, which is what keeps two writers from taking one number.
 * Subscribers hear of it only once the transaction commits.
 *
 * Refused: a session that doesn't exist, one that has ended (bar what follows a hand back), and a payload that
 * couldn't hash the same everywhere (a Date, NaN, a lone surrogate in an agent's text).
 *
 * `at` is for the owner of a row that holds the same time as its event (a session's start); everyone else leaves it.
 */
export function append(
  ctx: Ctx,
  tx: Tx,
  sessionId: string,
  input: EventInput,
  at = ctx.clock.now(),
): Result<StoredEvent, AppError> {
  const current = store.head(tx, sessionId)
  if (!current) return err(notFound('session', sessionId))
  if ((current.state === 'handed_back' || current.state === 'closed') && !AFTER_END[current.state].includes(input.type))
    return err(
      appError('SESSION_ENDED', `The session has ended (${current.state}); ${input.type} can't be logged now`, {
        details: { state: current.state, type: input.type },
      }),
    )
  let payloadJson: string
  try {
    payloadJson = canonicalJson(input.payload)
  } catch (error) {
    if (error instanceof CanonicalJsonError) return err(appError('BAD_INPUT', error.message))
    throw error
  }
  const unhashed = {
    sessionId,
    seq: current.event_count,
    id: ctx.newId<'event'>(),
    type: input.type,
    actor: input.actor,
    prev: current.head_hash,
    payload: JSON.parse(payloadJson) as Record<string, unknown>,
    at,
  }
  const event: StoredEvent = { ...unhashed, hash: eventHash(unhashed) }
  store.insertEvent(tx, event, payloadJson)
  tx.afterCommit(() => ctx.bus.notify(busKey(sessionId)))
  return ok(event)
}

export type BrokenReason =
  /** An event is missing: the numbers skip one. */
  | 'missing'
  /** An event's content doesn't match its own hash: it was changed, or moved to another place in the log. */
  | 'changed'
  /** An event doesn't point at the hash of the one before it. */
  | 'wrong_link'
  /** The log ends before (or after) where the session's head says it does: events were dropped from the end. */
  | 'head_mismatch'

export type ChainReport =
  | { readonly intact: true; readonly count: number; readonly head: string | null }
  | { readonly intact: false; readonly firstBrokenSeq: number; readonly reason: BrokenReason }

/** Walks events in seq order and names the first broken link. `expected` is the session's own head, when known. */
export function firstBrokenLink(
  events: Iterable<StoredEvent>,
  expected?: { readonly count: number; readonly head: string | null },
): ChainReport {
  let next = 0
  let prev: string | null = null
  for (const event of events) {
    if (event.seq !== next) return { intact: false, firstBrokenSeq: next, reason: 'missing' }
    if (event.prev !== prev) return { intact: false, firstBrokenSeq: next, reason: 'wrong_link' }
    if (eventHash(event) !== event.hash) return { intact: false, firstBrokenSeq: next, reason: 'changed' }
    prev = event.hash
    next++
  }
  if (expected && (expected.count !== next || expected.head !== prev))
    return { intact: false, firstBrokenSeq: Math.min(next, expected.count), reason: 'head_mismatch' }
  return { intact: true, count: next, head: prev }
}

/** The chain check for one session, from seq 0, a page at a time. */
export function checkChain(reader: Reader, sessionId: string): ChainReport {
  const session = store.getSession(reader, sessionId)
  function* walk() {
    let after = -1
    for (;;) {
      const page = reader
        .all<{ seq: number }>('SELECT seq FROM event WHERE session_id = ? AND seq > ? ORDER BY seq LIMIT 1000', [
          sessionId,
          after,
        ])
        .map((row) => store.getEvent(reader, sessionId, row.seq)!)
      yield* page
      if (page.length < 1000) return
      after = page.at(-1)!.seq
    }
  }
  return firstBrokenLink(walk(), session && { count: session.event_count, head: session.head_hash })
}

// ------------------------------------------------------------------ sessions

export function startSession(
  ctx: Ctx,
  input: { readonly leaseId: string; readonly roomId: string; readonly baseCommit: string },
): Result<Session, AppError> {
  const parsed = SessionStarted.safeParse(input)
  if (!parsed.success) return err(badInput(parsed.error))
  const { leaseId, roomId, baseCommit } = parsed.data
  return ctx.db.transact((tx) => {
    // One session at a time on a lease, and in a room: two would both write the same work. (Whether the lease is still
    // live and the room ready is for the factory and workspace modules to say, through their own index.ts.)
    const open = store.openSessionsOn(tx, leaseId, roomId)
    if (open.length > 0)
      return err(
        appError('SESSION_ALREADY_OPEN', 'A session is already open on this lease or in this room', {
          details: { sessionId: open[0]!.id },
        }),
      )
    const id = ctx.newId<'session'>()
    const now = ctx.clock.now()
    try {
      store.insertSession(tx, { id, lease_id: leaseId, room_id: roomId, base_commit: baseCommit, started_at: now })
    } catch (error) {
      if (isMissingLink(error))
        return err(appError('NOT_FOUND', 'No such lease or room', { details: { leaseId, roomId } }))
      throw error
    }
    const started = append(ctx, tx, id, { type: 'session.started', actor: 'engine', payload: parsed.data }, now)
    if (!started.ok) return started
    return ok(toSession(store.getSession(tx, id)!))
  })
}

/**
 * Picks a session back up (after the engine or its room restarted). The chain is checked first, from seq 0: a broken
 * log is named, and nothing more is written to it.
 */
export function resumeSession(
  ctx: Ctx,
  sessionId: SessionId,
  after: SessionResumed['after'],
): Result<Session, AppError> {
  const parsed = SessionResumed.safeParse({ after })
  if (!parsed.success) return err(badInput(parsed.error))
  return ctx.db.transact((tx) => {
    const row = store.getSession(tx, sessionId)
    if (!row) return err(notFound('session', sessionId))
    if (row.state !== 'active')
      return err(appError('SESSION_NOT_ACTIVE', `The session is ${row.state}`, { details: { state: row.state } }))
    const chain = checkChain(tx, sessionId)
    if (!chain.intact)
      return err(
        appError('LOG_BROKEN', `The log is broken at event ${chain.firstBrokenSeq} (${chain.reason})`, {
          details: { firstBrokenSeq: chain.firstBrokenSeq, reason: chain.reason },
        }),
      )
    const resumed = append(ctx, tx, sessionId, { type: 'session.resumed', actor: 'engine', payload: parsed.data })
    if (!resumed.ok) return resumed
    return ok(toSession(store.getSession(tx, sessionId)!))
  })
}

export function endSession(ctx: Ctx, sessionId: SessionId, state: SessionEnded['state']): Result<Session, AppError> {
  const parsed = SessionEnded.safeParse({ state })
  if (!parsed.success) return err(badInput(parsed.error))
  return ctx.db.transact((tx) => {
    const row = store.getSession(tx, sessionId)
    if (!row) return err(notFound('session', sessionId))
    if (row.state !== 'active' && row.state !== 'lease_lost')
      return err(appError('SESSION_ENDED', `The session has already ended (${row.state})`))
    const event = append(ctx, tx, sessionId, { type: 'session.ended', actor: 'engine', payload: parsed.data })
    if (!event.ok) return event
    store.endSession(tx, sessionId, parsed.data.state, event.value.at)
    return ok(toSession(store.getSession(tx, sessionId)!))
  })
}

export function getSession(ctx: Ctx, sessionId: string): Result<Session, AppError> {
  const row = ctx.db.read((r) => store.getSession(r, sessionId))
  return row ? ok(toSession(row)) : err(notFound('session', sessionId))
}

/** The session being worked in now: the latest one still active. */
export function currentSession(ctx: Ctx): Session | null {
  const row = ctx.db.read((r) => store.latestActiveSession(r))
  return row ? toSession(row) : null
}

/** A page of the log, from `fromSeq`. `nextSeq` is where the next page starts, or null at the end. */
export function logPage(
  ctx: Ctx,
  sessionId: string,
  page: { readonly fromSeq?: number; readonly limit?: number } = {},
): Result<{ events: StoredEvent[]; nextSeq: number | null }, AppError> {
  const fromSeq = page.fromSeq ?? 0
  const limit = Math.min(Math.max(page.limit ?? 200, 1), 1000)
  if (!Number.isInteger(fromSeq) || fromSeq < 0) return err(appError('BAD_INPUT', 'fromSeq must be a whole number ≥ 0'))
  return ctx.db.read((r) => {
    if (!store.getSession(r, sessionId)) return err(notFound('session', sessionId))
    const events = store.events(r, sessionId, fromSeq, limit + 1)
    const more = events.length > limit
    return ok({ events: events.slice(0, limit), nextSeq: more ? events[limit]!.seq : null })
  })
}

/**
 * Live events for the UI: every event from `fromSeq` on, then each new one as it commits, until `signal` aborts.
 * Resumable: a client that drops comes back with the seq after the last one it saw, and gets no gap and no repeat.
 */
export function subscribe(
  ctx: Ctx,
  sessionId: string,
  options: { readonly fromSeq: number; readonly signal?: AbortSignal; readonly pageSize?: number },
): Result<AsyncIterable<StoredEvent>, AppError> {
  const { fromSeq, signal, pageSize = 200 } = options
  if (!Number.isInteger(fromSeq) || fromSeq < 0) return err(appError('BAD_INPUT', 'fromSeq must be a whole number ≥ 0'))
  if (!ctx.db.read((r) => store.getSession(r, sessionId))) return err(notFound('session', sessionId))
  async function* stream() {
    let next = fromSeq
    while (!signal?.aborted) {
      // Wait first, read second: an event committed between the two still wakes us.
      const waiter = ctx.bus.waiter(busKey(sessionId), signal)
      const page = ctx.db.read((r) => store.events(r, sessionId, next, pageSize))
      if (page.length > 0) waiter.cancel()
      for (const event of page) {
        if (signal?.aborted) return
        yield event
        next = event.seq + 1
      }
      if (page.length === 0) await waiter.promise
    }
  }
  return ok(stream())
}

// ------------------------------------------------------------------ the command ledger

/**
 * Where a command may go from each state. `lost` means in flight when something died: it's resent, given up, or
 * settled by its real answer arriving late (so a patch already applied isn't sent again).
 */
const NEXT: Record<CommandState, readonly CommandState[]> = {
  pending: ['sent', 'lost', 'failed'],
  sent: ['done', 'failed', 'lost'],
  lost: ['sent', 'done', 'failed'],
  done: [],
  failed: [],
}

function move(ctx: Ctx, tx: Tx, key: string, to: CommandState, resultSeq: number | null): Result<Command, AppError> {
  const row = store.getCommand(tx, key)
  if (!row) return err(notFound('command', key))
  if (!NEXT[row.state].includes(to))
    return err(
      appError(
        row.state === 'done' || row.state === 'failed' ? 'ALREADY_SETTLED' : 'BAD_TRANSITION',
        `A ${row.state} command can't become ${to}`,
        {
          details: { from: row.state, to },
        },
      ),
    )
  store.updateCommand(tx, key, {
    state: to,
    attempts: to === 'sent' ? row.attempts + 1 : row.attempts,
    result_seq: resultSeq,
    updated_at: ctx.clock.now(),
  })
  return ok(toCommand(store.getCommand(tx, key)!))
}

/**
 * Records a command before it's sent, in the transaction that logs why (`issuedSeq`). Issuing the same key again
 * returns the command already there, so a retry after a crash can't make a second one.
 */
export function issue(
  ctx: Ctx,
  tx: Tx,
  input: {
    readonly sessionId: string
    readonly runId?: string | null
    readonly kind: CommandKind
    readonly issuedSeq: number
    readonly idempotencyKey?: string
  },
): Result<Command, AppError> {
  const key = input.idempotencyKey ?? ctx.newId()
  const existing = store.getCommand(tx, key)
  if (existing) {
    const same = existing.session_id === input.sessionId && existing.kind === input.kind
    return same
      ? ok(toCommand(existing))
      : err(appError('KEY_REUSED', 'That idempotency key belongs to another command', { details: { key } }))
  }
  if (!store.getEvent(tx, input.sessionId, input.issuedSeq))
    return err(appError('BAD_INPUT', `No event ${input.issuedSeq} in session ${input.sessionId} to issue from`))
  store.insertCommand(tx, {
    id: ctx.newId(),
    session_id: input.sessionId,
    run_id: input.runId ?? null,
    kind: input.kind,
    idempotency_key: key,
    issued_seq: input.issuedSeq,
    updated_at: ctx.clock.now(),
  })
  return ok(toCommand(store.getCommand(tx, key)!))
}

/** Marks a command as sent (again, for a resend), counting the attempt. */
export const markSent = (ctx: Ctx, tx: Tx, key: string) => move(ctx, tx, key, 'sent', null)

/**
 * Settles a command as done or failed, pointing at the event that ended it. Settling it again the same way is a no-op,
 * so a late duplicate answer is harmless; settling it the other way is refused.
 */
export function settle(
  ctx: Ctx,
  tx: Tx,
  key: string,
  outcome: { readonly state: 'done' | 'failed'; readonly resultSeq: number },
): Result<Command, AppError> {
  const row = store.getCommand(tx, key)
  if (row && row.state === outcome.state && row.result_seq === outcome.resultSeq) return ok(toCommand(row))
  if (row && outcome.resultSeq <= row.issued_seq)
    return err(appError('BAD_INPUT', 'A command ends after the event that started it'))
  if (row && !store.getEvent(tx, row.session_id, outcome.resultSeq))
    return err(appError('BAD_INPUT', `No event ${outcome.resultSeq} in session ${row.session_id} to settle with`))
  return move(ctx, tx, key, outcome.state, outcome.resultSeq)
}

/** After a crash: every command in flight (pending or sent) is now lost, to be resent or given up. */
export function markLost(ctx: Ctx, tx: Tx, sessionId: string, runId?: string): Command[] {
  return store.commandsIn(tx, sessionId, ['pending', 'sent'], runId).map((row) => {
    const moved = move(ctx, tx, row.idempotency_key, 'lost', null)
    if (!moved.ok) throw new Error(`markLost: ${moved.error.message}`)
    return moved.value
  })
}

/** Commands not yet settled, oldest first: pending, sent or lost. */
export const unsettled = (reader: Reader, sessionId: string, runId?: string): Command[] =>
  store.commandsIn(reader, sessionId, ['pending', 'sent', 'lost'], runId).map(toCommand)

// ------------------------------------------------------------------ blobs

export type BlobRef = { readonly sha256: string; readonly size: number }

/** Stores content by its SHA-256: the same content is stored once, however often it's put. */
export function putBlob(ctx: Ctx, tx: Tx, bytes: Uint8Array, mediaType: string): BlobRef {
  const hash = sha256(bytes)
  const existing = store.getBlob(tx, hash)
  const now = ctx.clock.now()
  if (!existing)
    store.insertBlob(tx, { sha256: hash, size: bytes.length, media_type: mediaType, bytes, created_at: now })
  else store.touchBlob(tx, hash, now, existing.bytes === null ? bytes : undefined) // pruned: the bytes come back
  return { sha256: hash, size: bytes.length }
}

export type BlobRead =
  | { readonly state: 'present'; readonly bytes: Uint8Array; readonly mediaType: string; readonly size: number }
  | { readonly state: 'pruned'; readonly mediaType: string; readonly size: number }
  | { readonly state: 'missing' }

export function readBlob(reader: Reader, hash: string): BlobRead {
  const row = store.getBlob(reader, hash)
  if (!row) return { state: 'missing' }
  if (row.bytes === null) return { state: 'pruned', mediaType: row.media_type, size: row.size }
  return { state: 'present', bytes: new Uint8Array(row.bytes), mediaType: row.media_type, size: row.size }
}

/** Drops a blob's bytes to save room. The hash stays, so whatever points at it still says what it was. */
export function pruneBlob(ctx: Ctx, tx: Tx, hash: string): void {
  store.pruneBlob(tx, hash, ctx.clock.now())
}
