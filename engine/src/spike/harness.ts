// SPIKE: what the spike's tests share. A run against the fake agent (started by the engine, or remote behind a proxy
// that can drop the network), the demo turn, and the checks every recovered turn must pass.

import { spawn, type ChildProcess } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { connect, createServer, type AddressInfo, type Server, type Socket } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import type { Duplex } from 'node:stream'
import { expect } from 'vitest'
import { agentProfile, seeded } from '../db/fixtures.ts'
import { FAKE_AGENT_PATH, type FakeAgentConfig, type FakeStep } from '../testing/fake-agent-config.ts'
import { firstBrokenLink, readLog, type StoredEvent } from './log.ts'
import { SpikeRun, type SpikeOptions } from './runner.ts'

export const BEFORE = 'export const refund = (cents: number) => Math.round(cents * 0.99)\n'
export const FIXED = 'export const refund = (cents: number) => Math.floor(cents * 0.99)\n'
export const PROMPT = 'Fix the refund rounding'

/** The demo turn: plan, read, explain, edit, run the tests, report. */
export const TURN: FakeStep[] = [
  { plan: ['Read the refund code', 'Fix the rounding', 'Run the tests'] },
  { read: 'src/refunds.ts' },
  { say: 'Rounding is off by one cent.' },
  { write: { path: 'src/refunds.ts', text: FIXED } },
  { tool: 'npm test' },
  { say: 'Fixed, and the tests pass.' },
]
/** The same turn with a step inserted at `index`. */
export const withStep = (index: number, step: FakeStep): FakeStep[] => [
  ...TURN.slice(0, index),
  step,
  ...TURN.slice(index),
]

/** Everything a test started, ended after each test. */
const cleanups: (() => Promise<void> | void)[] = []
export function onCleanUp(fn: () => Promise<void> | void) {
  cleanups.push(fn)
}
export async function cleanUp() {
  for (const fn of cleanups.splice(0).reverse()) await fn()
}

type Extra = Partial<
  Pick<SpikeOptions, 'maxRecoveries' | 'onUpdate' | 'stallMs' | 'stepTimeoutMs' | 'retryDelaysMs' | 'recapBudget'>
>

function workspace(agent: Omit<FakeAgentConfig, 'stateDir'>) {
  const { db, raw, clock, newId, ids } = seeded()
  const profileId = newId()
  agentProfile(raw, profileId)
  const dir = mkdtempSync(join(tmpdir(), 'avel-spike-'))
  const cwd = join(dir, 'work')
  mkdirSync(join(cwd, 'src'), { recursive: true })
  writeFileSync(join(cwd, 'src', 'refunds.ts'), BEFORE)
  writeFileSync(join(dir, 'outside.txt'), 'not yours')
  const config: FakeAgentConfig = { ...agent, stateDir: join(dir, 'agent-state') }
  const log = () => db.read((r) => readLog(r, ids.session))
  const commands = () =>
    db.read((r) =>
      r.all<{ idempotency_key: string; state: string; attempts: number }>(
        'SELECT idempotency_key, state, attempts FROM command ORDER BY issued_seq',
      ),
    )
  const base = { db, clock, newId, sessionId: ids.session, profileId, cwd }
  return { db, cwd, config, log, commands, base, sessionId: ids.session }
}

function track(run: SpikeRun) {
  cleanups.push(() => run.stop())
  return run
}

/** A run whose agent the engine starts itself, over stdio. */
export function setup(agent: Omit<FakeAgentConfig, 'stateDir'>, extra: Extra = {}) {
  const w = workspace(agent)
  const run = track(
    new SpikeRun({
      ...w.base,
      agent: { command: process.execPath, args: [FAKE_AGENT_PATH], env: { FAKE_AGENT: JSON.stringify(w.config) } },
      retryDelaysMs: [20],
      ...extra,
    }),
  )
  return { ...w, run }
}

/** A run whose agent is remote: already running, reached over TCP through a proxy the test can break. */
export async function setupRemote(agent: Omit<FakeAgentConfig, 'stateDir' | 'listen'>, extra: Extra = {}) {
  const w = workspace(agent)
  const { child, port } = await startListeningAgent({ ...w.config, listen: true })
  const proxy = await netProxy(port)
  cleanups.push(() => proxy.close())
  const run = track(new SpikeRun({ ...w.base, agent: { connect: proxy.connect }, retryDelaysMs: [20], ...extra }))
  return { ...w, run, proxy, agentProcess: child }
}

async function startListeningAgent(config: FakeAgentConfig): Promise<{ child: ChildProcess; port: number }> {
  const child = spawn(process.execPath, [FAKE_AGENT_PATH], {
    env: { PATH: process.env.PATH ?? '', FAKE_AGENT: JSON.stringify(config) },
    stdio: ['ignore', 'pipe', 'inherit'],
  })
  cleanups.push(() => void child.kill('SIGKILL'))
  const port = await new Promise<number>((resolve, reject) => {
    createInterface({ input: child.stdout! }).on('line', (line) => {
      if (line.startsWith('LISTENING ')) resolve(Number(line.slice('LISTENING '.length)))
    })
    child.once('exit', () => reject(new Error('The fake agent exited before listening')))
  })
  return { child, port }
}

/**
 * A TCP proxy between the engine and a remote agent, standing in for the network. `cut` drops every connection,
 * `down`/`up` refuse and accept new ones, and `freeze`/`thaw` keep connections open but carry nothing (a half-open
 * link, which neither side notices by itself).
 */
export async function netProxy(targetPort: number) {
  const open = new Set<Socket>()
  let frozen = false
  let server: Server | undefined
  let port = 0

  const listen = () =>
    new Promise<void>((resolve) => {
      const s = createServer((client) => {
        const upstream = connect(targetPort, '127.0.0.1')
        for (const socket of [client, upstream]) {
          open.add(socket)
          socket.on('error', () => {})
          socket.on('close', () => {
            open.delete(socket)
            client.destroy()
            upstream.destroy()
          })
        }
        client.on('data', (data) => frozen || upstream.write(data))
        upstream.on('data', (data) => frozen || client.write(data))
      })
      server = s
      s.listen(port, '127.0.0.1', () => {
        port = (s.address() as AddressInfo).port
        resolve()
      })
    })
  await listen()

  const cut = () => {
    for (const socket of open) socket.destroy()
  }
  return {
    connect: () =>
      new Promise<Duplex>((resolve, reject) => {
        const socket = connect(port, '127.0.0.1')
        socket.once('connect', () => resolve(socket))
        socket.once('error', reject)
      }),
    cut,
    down: () =>
      new Promise<void>((resolve) => {
        cut()
        server?.close(() => resolve())
        server = undefined
      }),
    up: listen,
    freeze: () => void (frozen = true),
    thaw: () => void (frozen = false),
    close: () => {
      cut()
      server?.close()
    },
  }
}

export const said = (events: StoredEvent[], from = 'agent') =>
  events.filter((e) => e.type === 'agent.message' && e.payload.from === from).map((e) => String(e.payload.text))
export const ofType = (events: StoredEvent[], type: string) => events.filter((e) => e.type === type)

type Turn = Pick<ReturnType<typeof workspace>, 'log' | 'commands' | 'cwd'>

/** What every recovered turn must show: one finished command, the edit made once, nothing logged twice, the chain whole. */
export function expectRecoveredTurn(t: Turn, how: 'resume' | 'load' | 'recap', cause = 'agent_killed') {
  const events = t.log()
  const interrupted = ofType(events, 'run.interrupted')
  const recovered = ofType(events, 'run.recovered')
  expect(interrupted.map((e) => e.payload.cause)).toEqual([cause])
  expect(recovered.map((e) => e.payload.how)).toEqual([how])
  expect(recovered[0]!.seq).toBeGreaterThan(interrupted[0]!.seq)

  const [command] = t.commands()
  expect(command).toMatchObject({ state: 'done', attempts: 2 })
  expect(recovered[0]!.payload.resentCommands).toEqual([command!.idempotency_key])

  expect(readFileSync(join(t.cwd, 'src', 'refunds.ts'), 'utf8')).toBe(FIXED)
  expect(ofType(events, 'agent.tool').filter((e) => e.payload.kind === 'write')).toHaveLength(1)
  const texts = said(events)
  expect(texts.filter((s) => s === 'Rounding is off by one cent.')).toHaveLength(1)
  expect(texts.filter((s) => s === 'Fixed, and the tests pass.')).toHaveLength(1)
  expect(ofType(events, 'agent.plan')).toHaveLength(1)
  const toolCalls = ofType(events, 'agent.tool')
    .map((e) => e.payload.toolCallId)
    .filter(Boolean)
  expect(new Set(toolCalls).size).toBe(toolCalls.length)
  expect(firstBrokenLink(events)).toBeNull()
}
