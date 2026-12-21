// The engine's entry point, started by the desktop shell (src-tauri/src/lib.rs). The contract with the shell:
//
// 1. The shell writes one JSON line on stdin: { "apiToken": "...", "factoryToken": "..." | null }. Tokens come only
//    this way, never as an argument or an environment variable, so they never show in a process list.
// 2. The engine opens its database, listens on 127.0.0.1 on a port the system picks, and prints one JSON line on
//    stdout: { "port": 1234 }. Nothing else goes to stdout; the log goes to stderr.
// 3. Every request needs the API token (api/server.ts).
// 4. The shell holds stdin open while it runs. When stdin closes, the engine stops, so it can't outlive the shell.
//
// Arguments, none of them secret: `--data-dir <path>` (default: the OS's app-data folder) and `--dev` (also accept
// the UI from Vite on localhost:1420).
//
// Run it with `npm run engine` (from the repo root, so a relative `--data-dir` is from there).
import { mkdirSync, readFileSync, realpathSync } from 'node:fs'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'
import { createInterface, type Interface } from 'node:readline'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { router } from './api/router.ts'
import { APP_ORIGINS, DEV_ORIGINS, startServer } from './api/server.ts'
import { openDatabase } from './db/db.ts'
import { systemClock } from './kernel/clock.ts'
import { createCtx } from './kernel/ctx.ts'
import { createLogger } from './kernel/logger.ts'
import { appError, err, ok, type Result } from './kernel/result.ts'

type Hello = { readonly apiToken: string; readonly factoryToken: string | null }

/** The shortest API token the engine accepts. The shell makes 32 random bytes; this only stops a mistake. */
export const MIN_TOKEN_LENGTH = 32
/** How long the shell has to send its first line. */
const HELLO_TIMEOUT_MS = 10_000

/** The shell's first line. Its text is never repeated in the error, since it holds the tokens. */
export function parseHello(line: string): Result<Hello> {
  let value: unknown
  try {
    value = JSON.parse(line)
  } catch {
    return err(appError('BAD_INPUT', 'The first line on stdin must be JSON: { apiToken, factoryToken }.'))
  }
  const v = (value ?? {}) as Partial<Record<keyof Hello, unknown>>
  if (typeof v.apiToken !== 'string' || v.apiToken.length < MIN_TOKEN_LENGTH) {
    return err(appError('BAD_INPUT', `apiToken must be a string of at least ${MIN_TOKEN_LENGTH} characters.`))
  }
  if (v.factoryToken != null && typeof v.factoryToken !== 'string') {
    return err(appError('BAD_INPUT', 'factoryToken must be a string or null.'))
  }
  return ok({ apiToken: v.apiToken, factoryToken: v.factoryToken ?? null })
}

/** Where the engine keeps its database when no `--data-dir` is given. */
export function defaultDataDir(
  platform: NodeJS.Platform = process.platform,
  env: NodeJS.ProcessEnv = process.env,
  home: string = homedir(),
): string {
  if (platform === 'win32') return join(env.APPDATA ?? join(home, 'AppData', 'Roaming'), 'avel-ade')
  if (platform === 'darwin') return join(home, 'Library', 'Application Support', 'avel-ade')
  return join(env.XDG_DATA_HOME || join(home, '.local', 'share'), 'avel-ade')
}

const engineVersion = () =>
  (JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as { version: string }).version

/** The shell's first line, or null when stdin closes or the time runs out first. */
function firstLine(lines: Interface): Promise<string | null> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(null), HELLO_TIMEOUT_MS)
    const settle = (line: string | null) => {
      clearTimeout(timer)
      resolve(line)
    }
    lines.once('line', settle)
    lines.once('close', () => settle(null))
  })
}

/** Stops before the server starts: the reason on stderr (never the line itself), exit code 2. */
function fail(reason: string): never {
  process.stderr.write(`engine: ${reason}\n`)
  process.exit(2)
}

async function main() {
  const log = createLogger(systemClock)
  const { values } = parseArgs({
    options: { 'data-dir': { type: 'string' }, dev: { type: 'boolean', default: false } },
  })

  const lines = createInterface({ input: process.stdin })
  // stdin closing means the shell is gone. Watched from the start, so a close during start-up isn't missed.
  let shellGone = false
  lines.once('close', () => {
    shellGone = true
  })

  const line = await firstLine(lines)
  if (line === null) fail('no { apiToken, factoryToken } line on stdin')
  const hello = parseHello(line)
  if (!hello.ok) fail(hello.error.message)

  const dataDir = values['data-dir'] === undefined ? defaultDataDir() : resolve(values['data-dir'])
  mkdirSync(dataDir, { recursive: true })
  const db = openDatabase(join(dataDir, 'engine.sqlite'), {
    onBackup: (path) => log.info('copied the database before upgrading it', { path }),
  })
  const running = await startServer({
    apiToken: hello.value.apiToken,
    router,
    context: {
      ctx: createCtx(db, systemClock),
      version: engineVersion(),
      factoryToken: hello.value.factoryToken !== null,
    },
    origins: values.dev ? [...APP_ORIGINS, ...DEV_ORIGINS] : APP_ORIGINS,
    log,
  })

  const stop = () =>
    void running.close().then(() => {
      db.close()
      process.exit(0)
    })
  if (shellGone) return stop()
  lines.once('close', stop)

  process.stdout.write(`${JSON.stringify({ port: running.port })}\n`)
  log.info('listening', { port: running.port, dataDir, dev: values.dev })
}

// Run only when started as the program, not when a test imports it. (`import.meta.main` needs Node 24; CI has 22.)
if (process.argv[1] !== undefined && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) await main()
