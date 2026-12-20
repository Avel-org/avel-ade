// SPIKE (throwaway, docs/syllabus/backend.md Lesson 1): drive one agent process over ACP, log what it does into the
// hash-chained log, and bring it back by itself when the process dies or its session fails.
//
// What this proves, and what the real `agents` and `sessions` modules should take from it (ideas, not code):
// - Every prompt is a COMMAND first (the ledger), with an idempotency key that travels in the prompt's `_meta`. The
//   prompt's text lives in the event the command points at (`issued_seq`), so a resend needs nothing else.
// - When the process exits or the session fails: log `run.interrupted`, mark in-flight commands `lost`, start again,
//   get the session back (resume, else load, else a new session with a recap from the log), resend what was lost with
//   the same keys, and log `run.recovered`. After `maxRecoveries` failed tries in a row, the run stops as failed.
// - A resent turn can repeat updates the engine already logged. They're recognised by messageId and toolCallId, the
//   same plan again isn't news, and a write of the same content to the same file is a no-op: nothing is logged twice.
// - session/load replays the whole conversation; the replay is never logged again.
// - An agent that's alive but silent while working is hung: after `stallMs` it's killed and recovered like a crash.
// - When the engine itself dies, `SpikeRun.reopen` picks the run up from the database alone: what it had logged comes
//   from the log, not memory. The agent it had started is left running as an orphan; the real module must end it.
// - A remote agent is reached over a connection; a dropped one is `network_dropped`, and getting it back means
//   connecting again. Retries wait longer each time, and every recovery step has a time limit.
// - A load's replay is checked against the log: only what the engine missed is logged. After a resume, what a remote
//   agent said while disconnected is lost; ACP has no way to ask for it.
// - A recap is built within a size budget (recap.ts), and halved if the agent refuses it as too long.
// - The agent gets no environment of ours: only PATH and what its profile names. No token can reach it.

import { spawn, type ChildProcess } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, relative, resolve, sep } from 'node:path'
import { Readable, Writable, type Duplex } from 'node:stream'
import * as acp from '@agentclientprotocol/sdk'
import type { Db, Tx } from '../db/db.ts'
import type { Clock } from '../kernel/clock.ts'
import type { IdMaker } from '../kernel/ids.ts'
import { ok } from '../kernel/result.ts'
import { IDEMPOTENCY_KEY } from '../kernel/acp-meta.ts'
import { append, canonicalJson, readLog, sha256 } from './log.ts'
import { buildRecap } from './recap.ts'

export type SpikeOptions = {
  readonly db: Db
  readonly clock: Clock
  readonly newId: IdMaker
  readonly sessionId: string
  readonly profileId: string
  /**
   * The agent: a process to start (`env` is all it gets besides PATH), or a remote one to connect to. A remote agent
   * outlives a dropped connection: getting it back means connecting again.
   */
  readonly agent:
    | {
        readonly command: string
        readonly args: readonly string[]
        readonly env?: Readonly<Record<string, string>>
      }
    | { readonly connect: () => Promise<Duplex> }
  /** The workspace the agent works in. Its file reads and writes must stay inside. */
  readonly cwd: string
  /** Failed tries in a row before the run gives up. */
  readonly maxRecoveries?: number
  /** How long a working agent may stay silent before it's taken as hung, killed and recovered. Default two minutes. */
  readonly stallMs?: number
  /**
   * The most any one step of starting or recovering may take (connecting, initialize, getting a session, the recap),
   * so an agent that never answers fails the try instead of hanging the run. Kept apart from stallMs: starting a
   * process takes longer than an agent should stay silent mid-turn. Default two minutes.
   */
  readonly stepTimeoutMs?: number
  /** The wait before each retry after a failed one, the last repeating. Default 0.5 s, 2 s, 5 s, 10 s, 30 s. */
  readonly retryDelaysMs?: readonly number[]
  /** The most characters a recap may have. It's halved, twice at most, if the agent still refuses it. Default 32,000. */
  readonly recapBudget?: number
  /** For tests: called after each update from the agent has been handled. */
  readonly onUpdate?: (update: acp.SessionUpdate, run: SpikeRun) => void
}

export type InterruptCause =
  'agent_killed' | 'agent_stalled' | 'session_failed' | 'engine_restarted' | 'network_dropped'
type RunState = 'starting' | 'idle' | 'working' | 'recovering' | 'stopped' | 'failed'

type Attached = {
  /** The agent's process, when the engine started it; a remote agent has none here. */
  readonly child?: ChildProcess
  readonly conn: acp.ClientConnection
  readonly caps: acp.AgentCapabilities
  /** Ends it at once: kills the process, or drops the connection to a remote agent. */
  readonly end: () => void
}

export class SpikeRun {
  readonly runId: string
  private state: RunState = 'starting'
  private attached: Attached | undefined
  private agentSessionId: string | undefined
  private generation = 0
  private failuresInARow = 0
  private replaying = false
  private buffer: { messageId: string | null; text: string } | null = null
  private readonly seenMessages = new Set<string>()
  private readonly seenTools = new Set<string>()
  private lastPlan: string | undefined
  /** Every plan logged, so a replay doesn't log an older one again. */
  private readonly seenPlans = new Set<string>()
  private stallTimer: NodeJS.Timeout | undefined
  /** Why the engine killed the agent itself, so its exit is logged with the right cause. */
  private killedFor: InterruptCause | undefined
  private readonly waiting = new Map<string, { resolve: (r: acp.StopReason) => void; reject: (e: Error) => void }>()
  private recovery: Promise<void> | undefined

  private readonly options: SpikeOptions

  constructor(options: SpikeOptions, runId?: string) {
    this.options = options
    this.runId = runId ?? options.newId()
  }

  /**
   * After the engine itself restarts: picks an unfinished run back up from the database alone. What was in flight is
   * marked lost and resent, the agent is started again, and its session brought back the usual way. What the run
   * already logged comes from the log, not from memory, so a repeat after the restart is still recognised.
   */
  static async reopen(options: SpikeOptions, runId: string): Promise<SpikeRun> {
    const row = options.db.read((r) =>
      r.get<{ harness_session_id: string | null; ended_at: number | null }>(
        'SELECT harness_session_id, ended_at FROM agent_run WHERE id = ?',
        [runId],
      ),
    )
    if (!row) throw new Error(`No run ${runId}`)
    if (row.ended_at !== null) throw new Error(`Run ${runId} has already ended`)
    const run = new SpikeRun(options, runId)
    run.agentSessionId = row.harness_session_id ?? undefined
    for (const event of options.db.read((r) => readLog(r, options.sessionId))) {
      if (event.payload.runId !== runId) continue
      if (event.type === 'agent.message' && typeof event.payload.messageId === 'string')
        run.seenMessages.add(event.payload.messageId)
      if (event.type === 'agent.tool' && typeof event.payload.toolCallId === 'string')
        run.seenTools.add(event.payload.toolCallId)
      if (event.type === 'agent.plan') {
        run.lastPlan = canonicalJson(event.payload.entries)
        run.seenPlans.add(run.lastPlan)
      }
    }
    run.state = 'idle'
    run.interrupted('engine_restarted', {})
    await run.settled()
    return run
  }

  /** The agent process's id, for tests that kill it. */
  get pid(): number | undefined {
    return this.attached?.child?.pid
  }

  get status(): RunState {
    return this.state
  }

  /** Waits for any recovery in progress to finish. */
  async settled(): Promise<void> {
    while (this.recovery) await this.recovery
  }

  async start(): Promise<void> {
    const { clock, sessionId, profileId } = this.options
    this.attached = await this.launch()
    this.agentSessionId = await this.newSession(this.attached)
    this.write((tx) => {
      tx.run(
        `INSERT INTO agent_run (id, session_id, profile_id, role, state, paused, harness_session_id, started_at)
         VALUES (?, ?, ?, 'driver', 'plan', 0, ?, ?)`,
        [this.runId, sessionId, profileId, this.agentSessionId!, clock.now()],
      )
      this.log(tx, 'run.started', 'engine', { runId: this.runId, profileId, role: 'driver' })
    })
    this.state = 'idle'
  }

  /** Sends the person's prompt and resolves when the agent's turn ends, however many recoveries that takes. */
  prompt(text: string): Promise<acp.StopReason> {
    if (this.state === 'stopped' || this.state === 'failed')
      return Promise.reject(new Error(`The run has ${this.state}`))
    const key = this.options.newId()
    const done = new Promise<acp.StopReason>((resolve, reject) => this.waiting.set(key, { resolve, reject }))
    this.write((tx) => {
      const seq = this.log(tx, 'agent.message', 'person', { runId: this.runId, from: 'person', text })
      tx.run(
        `INSERT INTO command (id, session_id, run_id, kind, idempotency_key, state, attempts, issued_seq, updated_at)
         VALUES (?, ?, ?, 'prompt', ?, 'pending', 0, ?, ?)`,
        [this.options.newId(), this.options.sessionId, this.runId, key, seq, this.options.clock.now()],
      )
    })
    if (this.state !== 'recovering') this.send(key)
    return done
  }

  async stop(): Promise<void> {
    if (this.state === 'stopped' || this.state === 'failed') return
    this.state = 'stopped'
    this.quiet()
    this.write((tx) => {
      this.flush(tx, false)
      this.log(tx, 'run.stopped', 'person', { runId: this.runId, reason: 'stopped' })
      tx.run(`UPDATE agent_run SET ended_at = ?, end_reason = 'stopped' WHERE id = ?`, [
        this.options.clock.now(),
        this.runId,
      ])
    })
    this.detach()
    for (const { reject } of this.waiting.values()) reject(new Error('The run was stopped'))
    this.waiting.clear()
  }

  // ------------------------------------------------------------------ the agent process

  private async launch(): Promise<Attached> {
    const generation = ++this.generation
    const agent = this.options.agent
    const gone = (cause: InterruptCause, detail: Record<string, unknown>) => {
      if (generation !== this.generation) return
      this.interrupted(this.killedFor ?? cause, detail)
      this.killedFor = undefined
    }
    let stream: acp.Stream
    let child: ChildProcess | undefined
    let end: () => void
    if ('connect' in agent) {
      const socket = await this.limited(agent.connect(), 'connect')
      socket.on('error', () => {}) // its close is what we act on
      socket.on('close', () => gone('network_dropped', {}))
      stream = acp.ndJsonStream(Writable.toWeb(socket), Readable.toWeb(socket) as ReadableStream<Uint8Array>)
      end = () => socket.destroy()
    } else {
      // Nothing of ours reaches the agent: no token, no factory address. Only PATH and what its profile names.
      const started = spawn(agent.command, agent.args, {
        cwd: this.options.cwd,
        env: { PATH: process.env.PATH ?? '', ...agent.env },
        stdio: 'pipe',
      })
      child = started
      started.stderr.resume()
      started.stdin.on('error', () => {}) // a dead agent's pipe: its exit is what we act on
      started.on('exit', (code, signal) => gone('agent_killed', { exitCode: code, signal }))
      stream = acp.ndJsonStream(
        Writable.toWeb(started.stdin),
        Readable.toWeb(started.stdout) as ReadableStream<Uint8Array>,
      )
      end = () => {
        if (started.exitCode === null && started.signalCode === null) started.kill('SIGKILL')
      }
    }
    const conn = this.clientApp().connect(stream)
    try {
      const init = await this.limited(
        conn.agent.request('initialize', {
          protocolVersion: acp.PROTOCOL_VERSION,
          clientCapabilities: { fs: { readTextFile: true, writeTextFile: true } },
          clientInfo: { name: 'avel-engine-spike', version: '0.0.0' },
        }),
        'initialize',
      )
      return { child, conn, caps: init.agentCapabilities ?? {}, end }
    } catch (error) {
      end()
      throw error
    }
  }

  /** A step of starting or recovering that takes longer than stepTimeoutMs has failed: an agent may never answer. */
  private limited<T>(promise: Promise<T>, what: string): Promise<T> {
    const ms = this.options.stepTimeoutMs ?? 120_000
    let timer: NodeJS.Timeout | undefined
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error(`${what} took longer than ${ms} ms`)), ms)
    })
    return Promise.race([promise, timeout]).finally(() => clearTimeout(timer))
  }

  private async newSession(attached: Attached): Promise<string> {
    const created = await this.limited(
      attached.conn.agent.request('session/new', { cwd: this.options.cwd, mcpServers: [] }),
      'session/new',
    )
    return created.sessionId
  }

  private detach() {
    const attached = this.attached
    this.attached = undefined
    this.generation++ // its exit is expected now
    attached?.conn.close()
    attached?.end()
  }

  /** The agent did something: it isn't hung. While it's working, silence longer than stallMs means it is. */
  private alive() {
    clearTimeout(this.stallTimer)
    if (this.state !== 'working') return
    const attached = this.attached
    this.stallTimer = setTimeout(() => {
      if (this.state !== 'working' || this.attached !== attached || !attached) return
      this.killedFor = 'agent_stalled'
      attached.end() // its exit, or the connection's close, starts the recovery, logged as a stall
    }, this.options.stallMs ?? 120_000)
    this.stallTimer.unref()
  }

  private quiet() {
    clearTimeout(this.stallTimer)
    this.stallTimer = undefined
  }

  private ended() {
    return this.state === 'stopped' || this.state === 'failed'
  }

  private clientApp() {
    return acp
      .client({ name: 'avel-engine-spike' })
      .onNotification('session/update', ({ params }) => this.onUpdate(params))
      .onRequest('fs/read_text_file', ({ params }) => {
        if (this.ended()) throw acp.RequestError.invalidRequest({}, 'The run has ended')
        this.alive()
        const path = this.inside(params.path)
        this.write((tx) => {
          this.flush(tx, false) // what it said before reading comes first in the log
          this.log(tx, 'agent.tool', 'agent', {
            runId: this.runId,
            kind: 'read',
            path: relative(this.options.cwd, path),
          })
        })
        return { content: readFileSync(path, 'utf8') }
      })
      .onRequest('fs/write_text_file', ({ params }) => {
        if (this.ended()) throw acp.RequestError.invalidRequest({}, 'The run has ended')
        this.alive()
        const path = this.inside(params.path)
        // A resent turn may write the same thing again: the same content is a no-op, and isn't logged twice.
        if (existsSync(path) && readFileSync(path, 'utf8') === params.content) return {}
        mkdirSync(dirname(path), { recursive: true })
        writeFileSync(path, params.content)
        this.write((tx) => {
          this.flush(tx, false)
          this.log(tx, 'agent.tool', 'agent', {
            runId: this.runId,
            kind: 'write',
            path: relative(this.options.cwd, path),
            sha256: sha256(params.content),
          })
        })
        return {}
      })
  }

  /** The fence's smallest form: an agent's file access stays in the workspace. The real fence is Lesson 4. */
  private inside(path: string): string {
    const full = resolve(this.options.cwd, path)
    if (full !== this.options.cwd && !full.startsWith(this.options.cwd + sep)) {
      throw acp.RequestError.invalidParams({ path }, 'Outside the workspace')
    }
    return full
  }

  // ------------------------------------------------------------------ prompts and the ledger

  private send(key: string) {
    const attached = this.attached
    if (!attached || !this.agentSessionId) return
    const generation = this.generation
    const text = this.promptText(key)
    this.write((tx) => {
      tx.run(`UPDATE command SET state = 'sent', attempts = attempts + 1, updated_at = ? WHERE idempotency_key = ?`, [
        this.options.clock.now(),
        key,
      ])
      tx.run(`UPDATE agent_run SET state = 'working' WHERE id = ?`, [this.runId])
      this.log(tx, 'agent.state', 'engine', { runId: this.runId, state: 'working' })
    })
    this.state = 'working'
    this.alive()
    attached.conn.agent
      .request('session/prompt', {
        sessionId: this.agentSessionId,
        prompt: [{ type: 'text', text }],
        _meta: { [IDEMPOTENCY_KEY]: key },
      })
      .then(
        (response) => this.finished(key, response.stopReason),
        (error: unknown) => {
          // A closed connection means the process went: its exit starts the recovery. Anything else is the session.
          if (generation !== this.generation || attached.conn.signal.aborted) return
          this.interrupted('session_failed', { message: error instanceof Error ? error.message : String(error) })
        },
      )
  }

  /** The prompt's text, from the event its command points at. */
  private promptText(key: string): string {
    return this.options.db.read((r) => {
      const row = r.get<{ payload: string }>(
        `SELECT e.payload FROM command c JOIN event e ON e.session_id = c.session_id AND e.seq = c.issued_seq WHERE c.idempotency_key = ?`,
        [key],
      )
      return String((JSON.parse(row!.payload) as { text: string }).text)
    })
  }

  private finished(key: string, stopReason: acp.StopReason) {
    const settledNow = this.write((tx) => {
      const command = tx.get<{ state: string }>('SELECT state FROM command WHERE idempotency_key = ?', [key])
      if (command?.state === 'done') return false
      this.flush(tx, false)
      const seq = this.log(tx, 'agent.state', 'agent', { runId: this.runId, state: 'needs', stopReason })
      tx.run(`UPDATE command SET state = 'done', result_seq = ?, updated_at = ? WHERE idempotency_key = ?`, [
        seq,
        this.options.clock.now(),
        key,
      ])
      tx.run(`UPDATE agent_run SET state = 'needs' WHERE id = ?`, [this.runId])
      return true
    })
    if (!settledNow) return
    this.failuresInARow = 0
    const stillOpen = this.options.db.read((r) =>
      r.get<{ n: number }>(`SELECT count(*) AS n FROM command WHERE run_id = ? AND state IN ('pending', 'sent')`, [
        this.runId,
      ]),
    )!.n
    if (this.state === 'working' && stillOpen === 0) {
      this.state = 'idle'
      this.quiet()
    }
    this.waiting.get(key)?.resolve(stopReason)
    this.waiting.delete(key)
  }

  // ------------------------------------------------------------------ recovery

  private interrupted(cause: InterruptCause, detail: Record<string, unknown>) {
    if (this.state === 'stopped' || this.state === 'failed' || this.state === 'recovering' || this.state === 'starting')
      return
    this.state = 'recovering'
    this.quiet()
    const started = this.options.clock.now()
    const lost = this.write((tx) => {
      this.flush(tx, true)
      this.log(tx, 'run.interrupted', 'engine', { runId: this.runId, cause, ...detail })
      const keys = tx
        .all<{ idempotency_key: string }>(
          `SELECT idempotency_key FROM command WHERE run_id = ? AND state IN ('pending', 'sent') ORDER BY issued_seq`,
          [this.runId],
        )
        .map((row) => row.idempotency_key)
      tx.run(`UPDATE command SET state = 'lost', updated_at = ? WHERE run_id = ? AND state IN ('pending', 'sent')`, [
        this.options.clock.now(),
        this.runId,
      ])
      return keys
    })
    // A failed session can come back on the same process; anything else needs a new one.
    this.recovery = this.recover(cause, lost, started, cause !== 'session_failed').finally(() => {
      this.recovery = undefined
    })
  }

  private async recover(cause: InterruptCause, lost: string[], started: number, restart: boolean) {
    const max = this.options.maxRecoveries ?? 3
    const delays = this.options.retryDelaysMs ?? [500, 2000, 5000, 10_000, 30_000]
    let needsProcess = restart
    let tries = 0
    while (this.failuresInARow < max) {
      if (tries > 0) await new Promise((resolve) => setTimeout(resolve, delays[Math.min(tries - 1, delays.length - 1)]))
      if ((this.state as RunState) === 'stopped') return
      this.failuresInARow++
      tries++
      try {
        if (needsProcess || !this.attached) {
          this.detach()
          this.attached = await this.launch()
        }
        const how = await this.reattach(this.attached)
        this.write((tx) => {
          tx.run('UPDATE agent_run SET harness_session_id = ? WHERE id = ?', [this.agentSessionId!, this.runId])
          this.log(tx, 'run.recovered', 'engine', {
            runId: this.runId,
            after: cause,
            how,
            tookMs: this.options.clock.now() - started,
            tries,
            resentCommands: lost,
          })
        })
        this.state = 'idle'
        // what was lost, and anything prompted while the agent was away
        const toSend = this.options.db.read((r) =>
          r
            .all<{ idempotency_key: string }>(
              `SELECT idempotency_key FROM command WHERE run_id = ? AND state IN ('lost', 'pending') ORDER BY issued_seq`,
              [this.runId],
            )
            .map((row) => row.idempotency_key),
        )
        for (const key of toSend) this.send(key)
        return
      } catch {
        needsProcess = true // whatever failed, the next try starts from a fresh process
        if ((this.state as RunState) === 'stopped') return
      }
    }
    this.gaveUp(cause)
  }

  /** Gets the agent's session back: resume it, else load it (keeping only what the log lacks), else a new one with a recap. */
  private async reattach(attached: Attached): Promise<'resume' | 'load' | 'recap'> {
    const previous = this.agentSessionId
    if (previous && attached.caps.sessionCapabilities?.resume) {
      try {
        await this.limited(
          attached.conn.agent.request('session/resume', { sessionId: previous, cwd: this.options.cwd }),
          'session/resume',
        )
        return 'resume'
      } catch {
        // gone: try the next way
      }
    }
    if (previous && attached.caps.loadSession) {
      this.replaying = true
      try {
        await this.limited(
          attached.conn.agent.request('session/load', { sessionId: previous, cwd: this.options.cwd, mcpServers: [] }),
          'session/load',
        )
        this.write((tx) => this.flush(tx, false)) // what the replay held that the log didn't
        return 'load'
      } catch {
        this.buffer = null
        // gone: try the next way
      } finally {
        this.replaying = false
      }
    }
    this.agentSessionId = await this.newSession(attached)
    await this.sendRecap(attached)
    return 'recap'
  }

  /**
   * Tells a new session what happened, from the log, within the recap budget. An agent that refuses it as too long
   * gets one half the size, then a quarter; past that the recovery try fails.
   */
  private async sendRecap(attached: Attached) {
    const budget = this.options.recapBudget ?? 32_000
    const events = this.options.db.read((r) => readLog(r, this.options.sessionId))
    for (const [shrunk, size] of [budget, budget / 2, budget / 4].entries()) {
      const recap = buildRecap(events, this.runId, Math.floor(size))
      try {
        await this.limited(
          attached.conn.agent.request('session/prompt', {
            sessionId: this.agentSessionId!,
            prompt: [{ type: 'text', text: recap.text }],
            _meta: { [IDEMPOTENCY_KEY]: this.options.newId() },
          }),
          'the recap',
        )
      } catch (error) {
        if (error instanceof acp.RequestError && error.code === -32602 && shrunk < 2) continue // too long: smaller
        throw error
      }
      // Logged as what was sent (a digest and its size), not its text: the text is all in the log already.
      this.write((tx) => {
        this.flush(tx, false)
        this.log(tx, 'agent.message', 'engine', {
          runId: this.runId,
          from: 'engine',
          kind: 'recap',
          digest: sha256(recap.text),
          chars: recap.text.length,
          kept: recap.kept,
          leftOut: recap.leftOut,
          shrunk,
        })
      })
      return
    }
  }

  private gaveUp(cause: InterruptCause) {
    this.state = 'failed'
    this.quiet()
    this.write((tx) => {
      const seq = this.log(tx, 'run.stopped', 'engine', { runId: this.runId, reason: 'failed', after: cause })
      tx.run(
        `UPDATE command SET state = 'failed', result_seq = ?, updated_at = ? WHERE run_id = ? AND state = 'lost'`,
        [seq, this.options.clock.now(), this.runId],
      )
      tx.run(`UPDATE agent_run SET ended_at = ?, end_reason = 'failed' WHERE id = ?`, [
        this.options.clock.now(),
        this.runId,
      ])
    })
    this.detach()
    for (const { reject } of this.waiting.values())
      reject(new Error(`The agent couldn't be brought back after ${cause}`))
    this.waiting.clear()
  }

  // ------------------------------------------------------------------ what the agent says and does

  private onUpdate(params: acp.SessionNotification) {
    if (this.ended() || params.sessionId !== this.agentSessionId) return
    this.alive()
    const update = params.update
    // A load replays the whole conversation. What the log has already is recognised below; what has no id to be
    // recognised by is skipped, so a replay adds only what the engine missed (said while the connection was down).
    if (this.replaying && update.sessionUpdate === 'agent_message_chunk' && !update.messageId) return
    if (this.replaying && update.sessionUpdate === 'plan') {
      const digest = canonicalJson(update.entries.map((entry) => ({ content: entry.content, status: entry.status })))
      if (this.seenPlans.has(digest)) return
    }
    this.write((tx) => {
      switch (update.sessionUpdate) {
        case 'agent_message_chunk': {
          if (update.content.type !== 'text') break
          const id = update.messageId ?? null
          if (id && this.seenMessages.has(id)) break // a resent turn repeating itself
          if (this.buffer && this.buffer.messageId !== id) this.flush(tx, false)
          this.buffer ??= { messageId: id, text: '' }
          this.buffer.text += update.content.text
          break
        }
        case 'tool_call': {
          this.flush(tx, false)
          if (this.seenTools.has(update.toolCallId)) break
          this.seenTools.add(update.toolCallId)
          this.log(tx, 'agent.tool', 'agent', {
            runId: this.runId,
            toolCallId: update.toolCallId,
            title: update.title,
            kind: update.kind ?? 'other',
            status: update.status ?? 'pending',
          })
          break
        }
        case 'plan': {
          this.flush(tx, false)
          // A plan replaces the last one. The same plan again (a resent turn repeating itself) isn't news.
          const entries = update.entries.map((entry) => ({ content: entry.content, status: entry.status }))
          if (canonicalJson(entries) === this.lastPlan) break
          this.lastPlan = canonicalJson(entries)
          this.seenPlans.add(this.lastPlan)
          this.log(tx, 'agent.plan', 'agent', { runId: this.runId, entries })
          break
        }
        default:
          break // the spike logs messages, tools and plans; the rest waits for the agents module
      }
    })
    this.options.onUpdate?.(update, this)
  }

  /** Writes the message the agent was in the middle of, if any. */
  private flush(tx: Tx, partial: boolean) {
    const buffer = this.buffer
    this.buffer = null
    if (!buffer || buffer.text === '') return
    if (buffer.messageId) this.seenMessages.add(buffer.messageId)
    this.log(tx, 'agent.message', 'agent', {
      runId: this.runId,
      from: 'agent',
      text: buffer.text,
      ...(buffer.messageId ? { messageId: buffer.messageId } : {}),
      ...(partial ? { partial: true } : {}),
    })
  }

  // ------------------------------------------------------------------ helpers

  private write<T>(fn: (tx: Tx) => T): T {
    const result = this.options.db.transact((tx) => ok(fn(tx)))
    if (!result.ok) throw new Error('unreachable')
    return result.value
  }

  private log(
    tx: Tx,
    type: Parameters<typeof append>[1]['type'],
    actor: Parameters<typeof append>[1]['actor'],
    payload: Record<string, unknown>,
  ) {
    return append(tx, {
      sessionId: this.options.sessionId,
      id: this.options.newId(),
      type,
      actor,
      payload,
      at: this.options.clock.now(),
    })
  }
}
