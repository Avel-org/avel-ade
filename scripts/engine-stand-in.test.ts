// @vitest-environment node
import { type ChildProcessWithoutNullStreams, spawn } from 'node:child_process'
import { once } from 'node:events'
import { fileURLToPath } from 'node:url'

import { afterEach, expect, it } from 'vitest'

// The shell's side of the contract with the engine, against the stand-in: tokens on stdin only, the port on stdout,
// the API only with the per-launch token, and no process left once stdin closes.
const SCRIPT = fileURLToPath(new URL('./engine-stand-in.ts', import.meta.url))
const API = 'a'.repeat(64)
const FACTORY = 'factory-secret-for-the-test'
const running: ChildProcessWithoutNullStreams[] = []

function start(hello: object) {
  const child = spawn(process.execPath, [SCRIPT])
  running.push(child)
  let out = ''
  child.stdout.on('data', (d) => (out += d))
  child.stderr.on('data', (d) => (out += d))
  child.stdin.write(JSON.stringify(hello) + '\n')
  const port = new Promise<number>((resolve, reject) => {
    child.stdout.on('data', () => {
      const line = out.split('\n')[0]
      if (out.includes('\n')) resolve((JSON.parse(line) as { port: number }).port)
    })
    child.on('exit', (code) => reject(new Error(`exited ${code}: ${out}`)))
  })
  port.catch(() => {}) // a test that expects an exit doesn't wait for the port
  return { child, port, output: () => out }
}

afterEach(() => {
  for (const c of running.splice(0)) if (c.exitCode === null) c.kill()
})

it('takes its tokens on stdin, prints its port, and answers only with the per-launch token', async () => {
  const { child, port, output } = start({ apiToken: API, factoryToken: FACTORY })
  const p = await port
  expect(p).toBeGreaterThan(0)
  expect(child.spawnargs.join(' ')).not.toContain(FACTORY) // never on the command line

  const health = await fetch(`http://127.0.0.1:${p}/health`, { headers: { authorization: `Bearer ${API}` } })
  expect(health.status).toBe(200)
  expect(await health.json()).toEqual({ engine: 'stand-in', factoryToken: true })
  expect((await fetch(`http://127.0.0.1:${p}/health`)).status).toBe(401)
  expect((await fetch(`http://127.0.0.1:${p}/health`, { headers: { authorization: 'Bearer nope' } })).status).toBe(401)
  expect(output()).not.toContain(FACTORY) // never echoed
  expect(output()).not.toContain(API)
})

it('says when there is no factory token, without failing', async () => {
  const { port } = start({ apiToken: API, factoryToken: null })
  const res = await fetch(`http://127.0.0.1:${await port}/health`, { headers: { authorization: `Bearer ${API}` } })
  expect(await res.json()).toEqual({ engine: 'stand-in', factoryToken: false })
})

it('leaves no process behind once the shell closes its stdin', async () => {
  const { child, port } = start({ apiToken: API, factoryToken: null })
  const p = await port
  child.stdin.end()
  const [code] = await once(child, 'exit')
  expect(code).toBe(0)
  await expect(fetch(`http://127.0.0.1:${p}/health`)).rejects.toThrow('fetch failed')
})

it('refuses to start without a per-launch token', async () => {
  const { child } = start({ factoryToken: FACTORY })
  const [code] = await once(child, 'exit')
  expect(code).toBe(2)
})
