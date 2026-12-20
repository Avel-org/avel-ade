// A stand-in for the engine, so the desktop shell's plumbing can be built and tested before the engine exists
// (frontend build order step 2). It does exactly what the shell expects of the real engine, and nothing more:
//
// 1. It reads one JSON line on stdin: { "apiToken": "...", "factoryToken": "..." | null }. Tokens come only this way,
//    never as an argument or an environment variable, so they never show in a process list.
// 2. It listens on 127.0.0.1 only, on a port the system picks, and prints one JSON line on stdout: { "port": 1234 }.
// 3. It answers GET /health, and only with the per-launch token: { engine: "stand-in", factoryToken: true | false }.
//    It never echoes a token.
// 4. It exits when stdin closes, so it can't outlive the shell, however the shell ends.
//
// Run by the shell in development (src-tauri/src/lib.rs); not shipped. Logic belongs in the real engine.
import { createServer } from 'node:http'
import { createInterface } from 'node:readline'

interface Hello {
  apiToken: string
  factoryToken: string | null
}

const lines = createInterface({ input: process.stdin })
let hello: Hello | null = null

lines.once('line', (line) => {
  try {
    const v = JSON.parse(line) as Partial<Hello>
    if (typeof v.apiToken !== 'string' || v.apiToken.length < 32) throw new Error('no api token')
    hello = { apiToken: v.apiToken, factoryToken: typeof v.factoryToken === 'string' ? v.factoryToken : null }
  } catch {
    console.error('engine stand-in: the first line on stdin must be { apiToken, factoryToken }')
    process.exit(2)
  }
  listen(hello)
})
// The shell holds stdin open for as long as it runs. When it closes, the shell is gone: so is the engine.
process.stdin.on('end', () => process.exit(0))
process.stdin.on('close', () => process.exit(0))

function listen(h: Hello) {
  const server = createServer((req, res) => {
    // The UI's origin differs from the engine's (the webview, or Vite in development), so it may call cross-origin;
    // the token is what keeps other local processes and pages out.
    res.setHeader('Access-Control-Allow-Origin', '*')
    res.setHeader('Access-Control-Allow-Headers', 'authorization')
    if (req.method === 'OPTIONS') return void res.writeHead(204).end()
    if (req.headers.authorization !== `Bearer ${h.apiToken}`) return void res.writeHead(401).end()
    if (req.method === 'GET' && req.url === '/health') {
      res.writeHead(200, { 'content-type': 'application/json' })
      return void res.end(JSON.stringify({ engine: 'stand-in', factoryToken: h.factoryToken !== null }))
    }
    res.writeHead(404).end()
  })
  server.listen(0, '127.0.0.1', () => {
    const address = server.address()
    if (!address || typeof address === 'string') process.exit(3)
    process.stdout.write(JSON.stringify({ port: address.port }) + '\n')
  })
}
