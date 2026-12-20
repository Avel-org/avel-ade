// The spike's done-when (docs/backend-modules.md §8 step 1): the engine drives the fake agent over ACP into a
// hash-chained log, and carries on by itself after the agent is killed, at several points and three ways back.
// Every test starts real agent processes.

import { spawn } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { createInterface } from 'node:readline'
import { fileURLToPath } from 'node:url'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { openDatabase } from '../db/db.ts'
import { agentProfile, seeded } from '../db/fixtures.ts'
import { systemClock } from '../kernel/clock.ts'
import { idMaker } from '../kernel/ids.ts'
import { FAKE_AGENT_PATH, type FakeAgentConfig } from '../testing/fake-agent-config.ts'
import {
  BEFORE,
  cleanUp,
  expectRecoveredTurn,
  FIXED,
  ofType,
  onCleanUp,
  PROMPT,
  said,
  setup,
  TURN,
  withStep,
} from './harness.ts'
import { firstBrokenLink, readLog } from './log.ts'
import { SpikeRun } from './runner.ts'

vi.setConfig({ testTimeout: 30_000 })
afterEach(cleanUp)

describe('driving an agent over ACP', () => {
  it('turns a prompt into a hash-chained log, and the edit into the workspace', async () => {
    const t = setup({ sessions: 'resume', script: { [PROMPT]: TURN } })
    await t.run.start()
    await expect(t.run.prompt(PROMPT)).resolves.toBe('end_turn')

    const events = t.log()
    expect(events.map((e) => `${e.type}${e.payload.kind ? `:${String(e.payload.kind)}` : ''}`)).toEqual([
      'run.started',
      'agent.message',
      'agent.state',
      'agent.plan',
      'agent.tool:read',
      'agent.message',
      'agent.tool:write',
      'agent.tool:edit',
      'agent.tool:execute',
      'agent.message',
      'agent.state',
    ])
    expect(said(events, 'person')).toEqual([PROMPT])
    expect(said(events)).toEqual(['Rounding is off by one cent.', 'Fixed, and the tests pass.'])
    expect(t.commands()).toMatchObject([{ state: 'done', attempts: 1 }])
    expect(readFileSync(join(t.cwd, 'src', 'refunds.ts'), 'utf8')).toBe(FIXED)
    expect(firstBrokenLink(events)).toBeNull()
  })

  it('gives the agent none of the engine environment', async () => {
    vi.stubEnv('AVEL_FACTORY_TOKEN', 'demo-secret')
    const t = setup({ sessions: 'resume', script: { [PROMPT]: [{ env: ['AVEL_FACTORY_TOKEN', 'HOME', 'PATH'] }] } })
    await t.run.start()
    await t.run.prompt(PROMPT)
    vi.unstubAllEnvs()
    expect(said(t.log())).toEqual(['env: PATH'])
  })

  it('keeps the agent inside its workspace', async () => {
    const t = setup({ sessions: 'resume', script: { [PROMPT]: [{ read: '../outside.txt' }] } })
    await t.run.start()
    await t.run.prompt(PROMPT)
    expect(said(t.log())).toEqual([expect.stringMatching(/^refused: .*Outside the workspace/)])
    expect(ofType(t.log(), 'agent.tool')).toEqual([])
  })
})

describe('when the agent process is killed mid-turn, it comes back by itself', () => {
  const ways = [
    ['resume', 'resume'],
    ['load', 'load'],
    ['none', 'recap'],
  ] as const
  const points = [
    ['before it does anything', 0],
    ['after it read the file', 2],
    ['after it changed the file', 4],
    ['just before it finishes', 6],
  ] as const

  for (const [sessions, how] of ways) {
    for (const [point, index] of points) {
      it(`${point}, by ${how}`, async () => {
        const t = setup({ sessions, script: { [PROMPT]: withStep(index, { crash: 'exit' }) } })
        await t.run.start()
        await expect(t.run.prompt(PROMPT)).resolves.toBe('end_turn')
        expectRecoveredTurn(t, how)
      })
    }
  }

  it('logs the recap it sends a new session as a digest, not its text', async () => {
    const t = setup({ sessions: 'none', script: { [PROMPT]: withStep(4, { crash: 'exit' }) } })
    await t.run.start()
    await t.run.prompt(PROMPT)
    const recaps = ofType(t.log(), 'agent.message').filter((e) => e.payload.kind === 'recap')
    expect(recaps).toHaveLength(1)
    expect(recaps[0]!.payload).toMatchObject({ from: 'engine', digest: expect.stringMatching(/^[0-9a-f]{64}$/) })
    expect(recaps[0]!.payload.text).toBeUndefined()
  })

  it('when killed from outside, at a moment it did not choose', async () => {
    let killed = false
    const t = setup(
      // a pause after the edit, so the kill lands mid-turn rather than after the agent has already finished
      { sessions: 'load', script: { [PROMPT]: withStep(4, { sleep: 500 }) } },
      {
        onUpdate: (update, run) => {
          // the edit is made and announced, but the agent may not have saved that it's done: it will repeat it
          if (!killed && update.sessionUpdate === 'tool_call' && update.title.startsWith('Edit')) {
            killed = true
            process.kill(run.pid!, 'SIGKILL')
          }
        },
      },
    )
    await t.run.start()
    await expect(t.run.prompt(PROMPT)).resolves.toBe('end_turn')
    expect(killed).toBe(true)
    expectRecoveredTurn(t, 'load')
  })

  it('when killed between turns, with nothing in flight', async () => {
    const t = setup({ sessions: 'resume', script: { [PROMPT]: TURN, 'And the tests?': [{ say: 'All green.' }] } })
    await t.run.start()
    await t.run.prompt(PROMPT)
    process.kill(t.run.pid!, 'SIGKILL')
    await vi.waitFor(() => expect(ofType(t.log(), 'run.recovered')).toHaveLength(1))
    await t.run.settled()
    expect(ofType(t.log(), 'run.recovered')[0]!.payload.resentCommands).toEqual([])
    await expect(t.run.prompt('And the tests?')).resolves.toBe('end_turn')
    expect(said(t.log()).at(-1)).toBe('All green.')
    expect(firstBrokenLink(t.log())).toBeNull()
  })
})

describe('when the agent repeats itself after a resend', () => {
  // `redo`: the agent dies before saving that it finished the step before, so it does that step again. The engine
  // must recognise the repeat: the same message, tool call, plan or file content isn't logged twice.
  const repeats = [
    ['its plan', 1],
    ['what it said', 3],
    ['its edit', 4],
  ] as const
  for (const [sessions, how] of [
    ['resume', 'resume'],
    ['load', 'load'],
    ['none', 'recap'],
  ] as const) {
    for (const [what, index] of repeats) {
      it(`logs ${what} once, by ${how}`, async () => {
        const t = setup({ sessions, script: { [PROMPT]: withStep(index, { crash: 'exit', redo: true }) } })
        await t.run.start()
        await expect(t.run.prompt(PROMPT)).resolves.toBe('end_turn')
        expectRecoveredTurn(t, how)
      })
    }
  }
})

describe('when a session is loaded back', () => {
  it("doesn't log its replay again, even when messages have no ids to recognise them by", async () => {
    const t = setup({ sessions: 'load', noMessageIds: true, script: { [PROMPT]: withStep(4, { crash: 'exit' }) } })
    await t.run.start()
    await expect(t.run.prompt(PROMPT)).resolves.toBe('end_turn')
    expectRecoveredTurn(t, 'load')
  })
})

describe('when the agent hangs, alive but silent', () => {
  it('takes it as stalled, kills it and brings it back', async () => {
    const t = setup({ sessions: 'resume', script: { [PROMPT]: withStep(3, { crash: 'hang' }) } }, { stallMs: 1000 })
    await t.run.start()
    await expect(t.run.prompt(PROMPT)).resolves.toBe('end_turn')
    expectRecoveredTurn(t, 'resume', 'agent_stalled')
  })

  it('leaves a quiet agent alone while it is between turns', async () => {
    const t = setup({ sessions: 'resume', script: { [PROMPT]: TURN } }, { stallMs: 1000 })
    await t.run.start()
    await t.run.prompt(PROMPT)
    await new Promise((resolve) => setTimeout(resolve, 1500))
    expect(ofType(t.log(), 'run.interrupted')).toEqual([])
  })
})

describe('when the engine itself is killed mid-turn', () => {
  it('a new engine picks the run up from the database file alone', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'avel-spike-engine-'))
    const dbPath = join(dir, 'engine.sqlite')
    const cwd = join(dir, 'work')
    mkdirSync(join(cwd, 'src'), { recursive: true })
    writeFileSync(join(cwd, 'src', 'refunds.ts'), BEFORE)
    const seed = seeded(dbPath)
    const profileId = seed.newId()
    agentProfile(seed.raw, profileId)
    const sessionId = seed.ids.session
    seed.db.close()

    // a pause after the edit, so the engine is killed with the turn half done
    const agentConfig: FakeAgentConfig = {
      stateDir: join(dir, 'agent-state'),
      sessions: 'load',
      script: { [PROMPT]: withStep(4, { sleep: 1500 }) },
    }
    const agent = {
      command: process.execPath,
      args: [FAKE_AGENT_PATH],
      env: { FAKE_AGENT: JSON.stringify(agentConfig) },
    }
    const engine = spawn(process.execPath, [fileURLToPath(new URL('./engine-process.ts', import.meta.url))], {
      env: {
        PATH: process.env.PATH ?? '',
        SPIKE_ENGINE: JSON.stringify({ dbPath, sessionId, profileId, cwd, agent, prompt: PROMPT }),
      },
      stdio: ['ignore', 'pipe', 'inherit'],
    })
    const said: Record<string, string> = {}
    createInterface({ input: engine.stdout }).on('line', (line) => {
      const [word, value] = line.split(' ')
      said[word!] = value!
    })

    const db = openDatabase(dbPath)
    const log = () => db.read((r) => readLog(r, sessionId))
    await vi.waitFor(() => expect(ofType(log(), 'agent.tool').some((e) => e.payload.kind === 'write')).toBe(true), {
      timeout: 10_000,
    })
    const exited = new Promise((resolve) => engine.once('exit', resolve))
    engine.kill('SIGKILL')
    await exited

    // Killing the engine doesn't kill the agent it started: the orphan has to be dealt with (see the spike's notes).
    // Here the test does what a job object or process group would.
    const orphan = Number(said.AGENT)
    expect(() => process.kill(orphan, 0)).not.toThrow()
    process.kill(orphan, 'SIGKILL')

    const run = await SpikeRun.reopen(
      { db, clock: systemClock, newId: idMaker(systemClock), sessionId, profileId, cwd, agent },
      said.RUN!,
    )
    onCleanUp(() => run.stop())
    const commands = () =>
      db.read((r) =>
        r.all<{ idempotency_key: string; state: string; attempts: number }>(
          'SELECT idempotency_key, state, attempts FROM command',
        ),
      )
    await vi.waitFor(() => expect(commands()).toMatchObject([{ state: 'done' }]), { timeout: 10_000 })
    expectRecoveredTurn({ log, commands, cwd }, 'load', 'engine_restarted')
    expect(said.DONE).toBeUndefined() // the first engine never saw the turn end
  })
})

describe('when the session fails but the process lives', () => {
  it('starts a new session with a recap on the same process, and resends', async () => {
    const t = setup({ sessions: 'resume', script: { [PROMPT]: withStep(4, { crash: 'session' }) } })
    await t.run.start()
    const pid = t.run.pid
    await expect(t.run.prompt(PROMPT)).resolves.toBe('end_turn')
    expectRecoveredTurn(t, 'recap', 'session_failed')
    expect(t.run.pid).toBe(pid)
  })
})

describe('when it cannot be brought back', () => {
  it('stops the run as failed after the tries run out, and says so', async () => {
    const t = setup(
      { sessions: 'resume', script: { [PROMPT]: withStep(1, { crash: 'exit', times: 0 }) } },
      { maxRecoveries: 2 },
    )
    await t.run.start()
    await expect(t.run.prompt(PROMPT)).rejects.toThrow(/couldn't be brought back/)
    const events = t.log()
    expect(events.at(-1)).toMatchObject({ type: 'run.stopped', payload: { reason: 'failed', after: 'agent_killed' } })
    expect(t.commands()).toMatchObject([{ state: 'failed' }])
    expect(t.db.read((r) => r.get('SELECT end_reason FROM agent_run'))).toEqual({ end_reason: 'failed' })
    expect(t.run.status).toBe('failed')
    expect(firstBrokenLink(events)).toBeNull()
  })
})

describe('the log', () => {
  it('names the first broken link when an event is changed', async () => {
    const t = setup({ sessions: 'resume', script: { [PROMPT]: TURN } })
    await t.run.start()
    await t.run.prompt(PROMPT)
    const events = t.log()
    const tampered = events.map((e) => (e.seq === 3 ? { ...e, payload: { ...e.payload, entries: [] } } : e))
    expect(firstBrokenLink(tampered)).toBe(3)
  })
})
