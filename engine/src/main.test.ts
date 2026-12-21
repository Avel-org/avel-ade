// The contract with the shell (main.ts): one JSON line in, one JSON line out, tokens only on stdin and never echoed,
// and the engine gone when stdin closes. The process tests run the real entry point, as the shell does.
import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process'
import { existsSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, describe, expect, it } from 'vitest'
import { defaultDataDir, MIN_TOKEN_LENGTH, parseHello } from './main.ts'

const MAIN = fileURLToPath(new URL('./main.ts', import.meta.url))
const API_TOKEN = 'api-token-'.padEnd(64, 'x')
const FACTORY_TOKEN = 'factory-token-'.padEnd(64, 'y')

describe('parseHello', () => {
  it('takes the API token and the factory token, or null for none', () => {
    expect(parseHello(JSON.stringify({ apiToken: API_TOKEN, factoryToken: FACTORY_TOKEN }))).toEqual({
      ok: true,
      value: { apiToken: API_TOKEN, factoryToken: FACTORY_TOKEN },
    })
    expect(parseHello(JSON.stringify({ apiToken: API_TOKEN, factoryToken: null }))).toMatchObject({
      ok: true,
      value: { factoryToken: null },
    })
  })

  it('refuses a line that is not JSON, a short token, or a factory token that is not a string, without echoing it', () => {
    const lines = [
      `not json ${API_TOKEN}`,
      'null',
      JSON.stringify({ apiToken: 'x'.repeat(MIN_TOKEN_LENGTH - 1) }),
      JSON.stringify({ apiToken: API_TOKEN, factoryToken: 42 }),
    ]
    for (const line of lines) {
      const result = parseHello(line)
      expect(result).toMatchObject({ ok: false, error: { code: 'BAD_INPUT' } })
      expect(JSON.stringify(result)).not.toContain(API_TOKEN)
    }
  })
})

describe('defaultDataDir', () => {
  it("is the OS's app-data folder", () => {
    expect(defaultDataDir('win32', { APPDATA: 'C:\\Users\\demo\\AppData\\Roaming' }, 'C:\\Users\\demo')).toBe(
      join('C:\\Users\\demo\\AppData\\Roaming', 'avel-ade'),
    )
    expect(defaultDataDir('darwin', {}, '/Users/demo')).toBe('/Users/demo/Library/Application Support/avel-ade')
    expect(defaultDataDir('linux', {}, '/home/demo')).toBe('/home/demo/.local/share/avel-ade')
    expect(defaultDataDir('linux', { XDG_DATA_HOME: '/data' }, '/home/demo')).toBe('/data/avel-ade')
  })
})

describe('the engine process', () => {
  const started: ChildProcessWithoutNullStreams[] = []
  const dirs: string[] = []
  afterEach(async () => {
    await Promise.all(
      started
        .splice(0)
        .map((child) =>
          child.exitCode === null && child.signalCode === null
            ? new Promise((done) => child.once('exit', done).kill())
            : undefined,
        ),
    )
    for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true })
  })

  function start(args: string[] = []) {
    const dataDir = mkdtempSync(join(tmpdir(), 'avel-engine-'))
    dirs.push(dataDir)
    const child = spawn(process.execPath, [MAIN, '--data-dir', dataDir, ...args], { stdio: 'pipe' })
    started.push(child)
    let stdout = ''
    let stderr = ''
    child.stdout.on('data', (chunk: Buffer) => (stdout += chunk.toString()))
    child.stderr.on('data', (chunk: Buffer) => (stderr += chunk.toString()))
    const exited = new Promise<number | null>((resolve) => child.once('exit', (code) => resolve(code)))
    const firstLine = new Promise<string>((resolve, reject) => {
      child.stdout.on('data', () => {
        if (stdout.includes('\n')) resolve(stdout.slice(0, stdout.indexOf('\n')))
      })
      child.once('exit', (code) => reject(new Error(`exited ${code} before a line: ${stderr}`)))
    })
    firstLine.catch(() => {}) // the tests that expect an early exit never ask for a line
    return { child, dataDir, exited, firstLine, output: () => ({ stdout, stderr }) }
  }

  it('takes its tokens on stdin, prints only its port, serves with the token, and stops when stdin closes', async () => {
    const engine = start()
    engine.child.stdin.write(`${JSON.stringify({ apiToken: API_TOKEN, factoryToken: FACTORY_TOKEN })}\n`)
    const { port } = JSON.parse(await engine.firstLine) as { port: number }
    expect(port).toBeGreaterThan(0)
    expect(existsSync(join(engine.dataDir, 'engine.sqlite'))).toBe(true)

    const health = await fetch(`http://127.0.0.1:${port}/health`, { headers: { authorization: `Bearer ${API_TOKEN}` } })
    expect(await health.json()).toMatchObject({ engine: 'avel-engine', factoryToken: true })
    expect((await fetch(`http://127.0.0.1:${port}/health`)).status).toBe(401)

    engine.child.stdin.end()
    expect(await engine.exited).toBe(0)
    const { stdout, stderr } = engine.output()
    expect(stdout).toBe(`${JSON.stringify({ port })}\n`)
    for (const token of [API_TOKEN, FACTORY_TOKEN]) {
      expect(stdout).not.toContain(token)
      expect(stderr).not.toContain(token)
    }
  })

  it('stops when stdin closes while it is still starting, so it never outlives the shell', async () => {
    const engine = start()
    engine.child.stdin.end(`${JSON.stringify({ apiToken: API_TOKEN, factoryToken: null })}\n`)
    expect(await engine.exited).toBe(0)
  })

  it('exits with 2 on a bad first line, without repeating it', async () => {
    const engine = start()
    engine.child.stdin.end(`{"apiToken": "too short", "note": "${API_TOKEN}"}\n`)
    expect(await engine.exited).toBe(2)
    expect(engine.output().stdout).toBe('')
    expect(engine.output().stderr).toContain('apiToken')
    expect(engine.output().stderr).not.toContain(API_TOKEN)
  })

  it('exits with 2 when stdin closes before a line', async () => {
    const engine = start()
    engine.child.stdin.end()
    expect(await engine.exited).toBe(2)
    expect(engine.output().stdout).toBe('')
  })
})
