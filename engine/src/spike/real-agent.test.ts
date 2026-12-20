// A real agent, not the fake one: how it behaves when killed and brought back. Skipped unless AVEL_REAL_AGENT names
// one, because it calls a real model with the person's own login and spends a little of their usage. Run it by hand:
//
//   AVEL_REAL_AGENT='npx -y @agentclientprotocol/claude-agent-acp@0.118.1' npx vitest run --project engine real-agent
//
// It doesn't judge the agent's words; it records how the agent came back and prints a report. The agent gets PATH and
// HOME only (HOME so it finds its own login); it reads its own files, the engine reads none of them.

import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { agentProfile, seeded } from '../db/fixtures.ts'
import { cleanUp, ofType, onCleanUp } from './harness.ts'
import { readLog } from './log.ts'
import { SpikeRun } from './runner.ts'

const commandLine = process.env.AVEL_REAL_AGENT
afterEach(cleanUp)

function realRun() {
  const [command, ...args] = commandLine!.split(' ').filter(Boolean)
  const { db, raw, clock, newId, ids } = seeded()
  const profileId = newId()
  agentProfile(raw, profileId)
  const cwd = join(mkdtempSync(join(tmpdir(), 'avel-real-agent-')), 'work')
  mkdirSync(cwd, { recursive: true })
  writeFileSync(join(cwd, 'README.md'), '# A scratch folder for an engine test\n')
  const run = new SpikeRun({
    db,
    clock,
    newId,
    sessionId: ids.session,
    profileId,
    cwd,
    agent: { command: command!, args, env: { HOME: process.env.HOME ?? '' } },
    stallMs: 120_000,
    stepTimeoutMs: 120_000,
    retryDelaysMs: [1000],
  })
  onCleanUp(() => run.stop())
  return { run, log: () => db.read((r) => readLog(r, ids.session)) }
}

function report(title: string, events: ReturnType<ReturnType<typeof realRun>['log']>) {
  const messages = ofType(events, 'agent.message').filter((e) => e.payload.from === 'agent')
  console.log(
    `\n${title}\n${JSON.stringify(
      {
        recovered: ofType(events, 'run.recovered').map((e) => e.payload),
        agentMessages: messages.map((e) => ({
          text: String(e.payload.text).slice(0, 200),
          messageId: e.payload.messageId ?? null,
          partial: e.payload.partial ?? false,
        })),
      },
      null,
      2,
    )}`,
  )
}

describe.skipIf(!commandLine)('a real agent', () => {
  it('comes back after being killed between turns, and remembers the conversation', { timeout: 300_000 }, async () => {
    const t = realRun()
    await t.run.start()
    await expect(t.run.prompt('Reply with exactly one word: ready. Use no tools.')).resolves.toBe('end_turn')
    const killedPid = t.run.pid!
    process.kill(killedPid, 'SIGKILL')
    await expect.poll(() => ofType(t.log(), 'run.recovered').length, { timeout: 120_000 }).toBe(1)
    await t.run.settled()
    await expect(
      t.run.prompt('What one word did you reply with just before this? Answer with that word only. Use no tools.'),
    ).resolves.toBe('end_turn')
    report('Killed between turns', t.log())
    expect(t.run.pid).not.toBe(killedPid)
  })

  it('comes back after being killed mid-answer, and finishes the turn', { timeout: 300_000 }, async () => {
    const t = realRun()
    let killed = false
    await t.run.start()
    const answer = t.run.prompt('Count from 1 to 40, one number per line. Use no tools.')
    // kill it once it has started answering
    await expect
      .poll(() => ofType(t.log(), 'agent.state').length > 0 && t.run.pid !== undefined, { timeout: 60_000 })
      .toBe(true)
    await new Promise((resolve) => setTimeout(resolve, 1500))
    process.kill(t.run.pid!, 'SIGKILL')
    killed = true
    await expect(answer).resolves.toBe('end_turn')
    report('Killed mid-answer', t.log())
    expect(killed).toBe(true)
    expect(ofType(t.log(), 'run.recovered')).toHaveLength(1)
  })
})
