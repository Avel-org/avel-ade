// The fake agent: a small ACP agent that follows a script. It reads, writes, plans, talks, and crashes on cue, so the
// engine's tests can drive a real agent process over ACP without a real model. It stays after the spike: every later
// agent test uses it.
//
// Run as its own process: `node fake-agent.ts`, speaking ACP over stdio (or TCP, with `listen`), configured by the
// FAKE_AGENT env var (JSON, see FakeAgentConfig). It keeps its state in a file and saves it after every step, so after a kill it can pick up
// where it was, the way a harness that reloads its own session would.
//
// What it promises the engine, like a good harness would:
// - Each prompt carries an idempotency key in `_meta`. A prompt it already finished is answered again without
//   redoing anything; one it was part-way through continues from the next step.
// - Every message chunk has a messageId and every tool call a toolCallId, both stable across a resend, so the engine
//   can tell a repeat from something new.

import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:net'
import { join } from 'node:path'
import { Readable, Writable } from 'node:stream'
import * as acp from '@agentclientprotocol/sdk'
import { IDEMPOTENCY_KEY } from '../kernel/acp-meta.ts'
import type { FakeAgentConfig, FakeStep } from './fake-agent-config.ts'

type StoredSession = { cwd: string; alive: boolean; history: acp.SessionUpdate[] }
type State = {
  nextSession: number
  sessions: Record<string, StoredSession>
  /** By idempotency key: the next step to run, and the answer once the turn is finished. */
  turns: Record<string, { next: number; stopReason?: acp.StopReason }>
  /** How many times each crash step has fired. */
  crashes: Record<string, number>
}

const config = JSON.parse(process.env.FAKE_AGENT ?? '{}') as FakeAgentConfig
const statePath = join(config.stateDir, 'state.json')

function load(): State {
  try {
    return JSON.parse(readFileSync(statePath, 'utf8')) as State
  } catch {
    return { nextSession: 1, sessions: {}, turns: {}, crashes: {} }
  }
}

// Saved after every step, by rename, so a kill never leaves half a file.
function save() {
  mkdirSync(config.stateDir, { recursive: true })
  writeFileSync(`${statePath}.tmp`, JSON.stringify(state))
  renameSync(`${statePath}.tmp`, statePath)
}

const state = load()

function session(sessionId: string): StoredSession {
  const found = state.sessions[sessionId]
  if (!found?.alive) throw acp.RequestError.invalidParams({ sessionId }, 'Session not found')
  return found
}

async function update(client: acp.AgentContext, sessionId: string, change: acp.SessionUpdate) {
  session(sessionId).history.push(change)
  save()
  try {
    await client.notify('session/update', { sessionId, update: change })
  } catch (error) {
    if (config.whenDisconnected !== 'carry_on') throw error // nobody is listening: kept in the history all the same
  }
}

/** Turns in progress, by key: a resend waits for the earlier try to end, so one turn never runs twice at once. */
const running = new Map<string, Promise<unknown>>()

/** A refused read or write is something to say, as a real agent would, not a reason to fail the turn. */
function refused(client: acp.AgentContext, sessionId: string, id: string, error: unknown) {
  const message = error instanceof Error ? error.message : String(error)
  return update(client, sessionId, {
    sessionUpdate: 'agent_message_chunk',
    ...(config.noMessageIds ? {} : { messageId: id }),
    content: { type: 'text', text: `refused: ${message}` },
  })
}

async function runStep(
  client: acp.AgentContext,
  sessionId: string,
  key: string,
  index: number,
  step: FakeStep,
  signal: AbortSignal | undefined,
) {
  const id = `${key}:${index}`
  const cwd = session(sessionId).cwd
  if ('crash' in step) {
    const fired = state.crashes[id] ?? 0
    const times = step.times ?? 1
    if (times !== 0 && fired >= times) return
    state.crashes[id] = fired + 1
    if (step.redo) state.turns[key]!.next = Math.max(0, index - 1)
    save()
    if (step.crash === 'exit') process.kill(process.pid, 'SIGKILL')
    if (step.crash === 'hang') await new Promise(() => {})
    session(sessionId).alive = false
    save()
    throw acp.RequestError.internalError({ sessionId }, 'The session failed')
  }
  if ('say' in step) {
    await update(client, sessionId, {
      sessionUpdate: 'agent_message_chunk',
      ...(config.noMessageIds ? {} : { messageId: id }),
      content: { type: 'text', text: step.say },
    })
  } else if ('plan' in step) {
    await update(client, sessionId, {
      sessionUpdate: 'plan',
      entries: step.plan.map((content) => ({ content, priority: 'medium', status: 'pending' })),
    })
  } else if ('tool' in step) {
    await update(client, sessionId, {
      sessionUpdate: 'tool_call',
      toolCallId: id,
      title: step.tool,
      kind: 'execute',
      status: 'completed',
    })
  } else if ('write' in step) {
    try {
      await client.request('fs/write_text_file', {
        sessionId,
        path: join(cwd, step.write.path),
        content: step.write.text,
      })
    } catch (error) {
      return refused(client, sessionId, id, error)
    }
    await update(client, sessionId, {
      sessionUpdate: 'tool_call',
      toolCallId: id,
      title: `Edit ${step.write.path}`,
      kind: 'edit',
      status: 'completed',
    })
  } else if ('read' in step) {
    try {
      await client.request('fs/read_text_file', { sessionId, path: join(cwd, step.read) })
    } catch (error) {
      return refused(client, sessionId, id, error)
    }
  } else if ('sleep' in step) {
    await new Promise((resolve) => {
      const timer = setTimeout(resolve, step.sleep)
      if (config.whenDisconnected !== 'carry_on')
        signal?.addEventListener('abort', () => (clearTimeout(timer), resolve(undefined)), { once: true })
    })
  } else if ('env' in step) {
    const seen = step.env.filter((name) => process.env[name] !== undefined)
    await update(client, sessionId, {
      sessionUpdate: 'agent_message_chunk',
      ...(config.noMessageIds ? {} : { messageId: id }),
      content: { type: 'text', text: `env: ${seen.join(',') || 'none'}` },
    })
  }
}

const capabilities: acp.AgentCapabilities = {
  loadSession: config.sessions === 'load',
  sessionCapabilities: config.sessions === 'resume' ? { resume: {} } : {},
}

/** One connection's agent. `signal` is aborted when that connection drops. */
function agentApp(connection: { signal?: AbortSignal }) {
  return acp
    .agent({ name: 'fake-agent' })
    .onRequest('initialize', () => ({
      protocolVersion: acp.PROTOCOL_VERSION,
      agentCapabilities: capabilities,
      agentInfo: { name: 'fake-agent', version: '1.0.0' },
    }))
    .onRequest('session/new', ({ params }) => {
      const sessionId = `fake-session-${state.nextSession++}`
      state.sessions[sessionId] = { cwd: params.cwd, alive: true, history: [] }
      save()
      return { sessionId }
    })
    .onRequest('session/resume', ({ params }) => {
      if (config.sessions !== 'resume') throw acp.RequestError.methodNotFound('session/resume')
      session(params.sessionId)
      return {}
    })
    .onRequest('session/load', async ({ params, client }) => {
      if (config.sessions !== 'load') throw acp.RequestError.methodNotFound('session/load')
      // Replays the whole conversation, as the protocol asks; the engine must not log again what it already has.
      for (const change of session(params.sessionId).history) {
        await client.notify('session/update', { sessionId: params.sessionId, update: change })
      }
      return {}
    })
    .onRequest('session/prompt', async ({ params, client }) => {
      session(params.sessionId)
      const key = String(params._meta?.[IDEMPOTENCY_KEY] ?? `unkeyed-${Date.now()}`)
      const text = params.prompt.map((block) => (block.type === 'text' ? block.text : '')).join('')
      if (config.maxPromptChars !== undefined && text.length > config.maxPromptChars)
        throw acp.RequestError.invalidParams({ length: text.length }, 'Prompt is too long')
      await running.get(key)?.catch(() => {}) // an earlier try of this turn, on a connection that dropped
      const turn = (state.turns[key] ??= { next: 0 })
      if (turn.stopReason) return { stopReason: turn.stopReason } // finished before: answer again, redo nothing

      const steps: readonly FakeStep[] = text.startsWith('Recap:')
        ? [{ say: 'Caught up.' }]
        : (config.script[text] ?? [{ say: 'Done.' }])
      const work = (async () => {
        for (; turn.next < steps.length; turn.next++) {
          if (connection.signal?.aborted && config.whenDisconnected !== 'carry_on') throw new Error('Disconnected')
          await runStep(client, params.sessionId, key, turn.next, steps[turn.next]!, connection.signal)
          save()
        }
        turn.stopReason = 'end_turn'
        save()
      })()
      running.set(key, work)
      try {
        await work
      } finally {
        if (running.get(key) === work) running.delete(key)
      }
      return { stopReason: 'end_turn' as const }
    })
}

if (config.listen) {
  const server = createServer((socket) => {
    socket.on('error', () => {}) // a dropped connection: its turns notice by its signal
    const connection: { signal?: AbortSignal } = {}
    const conn = agentApp(connection).connect(
      acp.ndJsonStream(Writable.toWeb(socket), Readable.toWeb(socket) as ReadableStream<Uint8Array>),
    )
    connection.signal = conn.signal
  })
  server.listen(0, '127.0.0.1', () => {
    const address = server.address()
    process.stdout.write(`LISTENING ${typeof address === 'object' && address ? address.port : 0}\n`)
  })
} else {
  const connection: { signal?: AbortSignal } = {}
  const conn = agentApp(connection).connect(
    acp.ndJsonStream(Writable.toWeb(process.stdout), Readable.toWeb(process.stdin) as ReadableStream<Uint8Array>),
  )
  connection.signal = conn.signal
}
