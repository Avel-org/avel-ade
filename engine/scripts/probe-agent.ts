// Asks a real ACP agent what it can do to bring a session back, without starting a session or calling a model: free
// to run. `npm run probe-agent -w engine -- <command> [args…]`, e.g.
//   npm run probe-agent -w engine -- npx -y @agentclientprotocol/claude-agent-acp@0.118.1
//
// The agent gets PATH and HOME only (HOME so it can find its own login). It reads its own files; we read none.

import { spawn } from 'node:child_process'
import { Readable, Writable } from 'node:stream'
import * as acp from '@agentclientprotocol/sdk'

const [command, ...args] = process.argv.slice(2)
if (!command) {
  console.error('Usage: probe-agent <command> [args…]')
  process.exit(2)
}
const child = spawn(command, args, {
  env: { PATH: process.env.PATH ?? '', HOME: process.env.HOME ?? '' },
  stdio: ['pipe', 'pipe', 'inherit'],
})
const conn = acp
  .client({ name: 'avel-probe' })
  .connect(acp.ndJsonStream(Writable.toWeb(child.stdin), Readable.toWeb(child.stdout) as ReadableStream<Uint8Array>))
const timer = setTimeout(() => {
  console.error('No answer to initialize within 120 s')
  child.kill('SIGKILL')
  process.exit(1)
}, 120_000)
try {
  const init = await conn.agent.request('initialize', {
    protocolVersion: acp.PROTOCOL_VERSION,
    clientCapabilities: { fs: { readTextFile: true, writeTextFile: true } },
    clientInfo: { name: 'avel-probe', version: '0.0.0' },
  })
  const caps = init.agentCapabilities ?? {}
  console.log(
    JSON.stringify(
      {
        agent: init.agentInfo ?? null,
        protocolVersion: init.protocolVersion,
        bringsSessionsBack: {
          resume: Boolean(caps.sessionCapabilities?.resume),
          load: Boolean(caps.loadSession),
        },
        capabilities: caps,
        authMethods: (init.authMethods ?? []).map((method) => method.id),
      },
      null,
      2,
    ),
  )
} finally {
  clearTimeout(timer)
  child.kill('SIGKILL')
}
