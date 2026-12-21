// The engine API's HTTP server (backend-modules.md §6). It listens on 127.0.0.1 only, and every request passes three
// gates before any route runs:
//   1. Host must be 127.0.0.1:<port>, so a web page can't reach it by pointing a domain at 127.0.0.1 (DNS rebinding).
//   2. Origin, when there is one, must be the app's own, so another page in a browser can't call it.
//   3. The per-launch API token, as `Authorization: Bearer …`, compared in constant time. Preflights alone skip it,
//      because browsers send them without credentials; they answer only the app's origins.
// Routes are oRPC, under /rpc. GET /health answers the same as engine.health, for the shell's first check.
import { createHash, timingSafeEqual } from 'node:crypto'
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http'
import type { AddressInfo } from 'node:net'
import { createRouterClient } from '@orpc/server'
import { RPCHandler } from '@orpc/server/node'
import type { Logger } from '../kernel/logger.ts'
import { toContractError, toRequestError } from './errors.ts'
import type { ApiContext, Router } from './router.ts'

/** The app's own origins: Tauri's webview on macOS and Linux, and on Windows. */
export const APP_ORIGINS = ['tauri://localhost', 'http://tauri.localhost', 'https://tauri.localhost'] as const
/** Vite, when the shell runs the UI in development (`--dev`). */
export const DEV_ORIGINS = ['http://localhost:1420'] as const

export type ServerOptions = {
  readonly apiToken: string
  /** The routes: the engine's `router`, or a test's own built from the same contract. */
  readonly router: Router
  readonly context: ApiContext
  readonly origins: readonly string[]
  readonly log: Logger
}

export type RunningServer = {
  readonly port: number
  readonly server: Server
  close(): Promise<void>
}

const digest = (text: string) => createHash('sha256').update(text).digest()

export function startServer(options: ServerOptions): Promise<RunningServer> {
  const { router, context, log } = options
  const expected = digest(`Bearer ${options.apiToken}`)
  const origins = new Set(options.origins)

  // Around a route: whatever it throws becomes a contract error, and a bug is logged with the route's name.
  const routeErrors = async ({ next, path }: { next: () => Promise<unknown>; path: readonly string[] }) => {
    try {
      return await next()
    } catch (thrown) {
      throw toContractError(thrown, (bug) =>
        log.error('a route failed', {
          route: path.join('.'),
          error: bug instanceof Error ? (bug.stack ?? bug.message) : String(bug),
        }),
      )
    }
  }
  const handler = new RPCHandler(router, {
    // Outside the route: decoding the request happens here, before any route runs.
    interceptors: [
      async ({ next }) => {
        try {
          return await next()
        } catch (thrown) {
          // Only the error's kind: a parser's message quotes the body, and a body can hold anything.
          throw toRequestError(thrown, (other) =>
            log.warn('a request could not be read', { error: other instanceof Error ? other.name : typeof other }),
          )
        }
      },
    ],
    clientInterceptors: [routeErrors],
  })
  // GET /health goes through the same routes and the same error handling, without oRPC's wire format.
  const local = createRouterClient(router, { context, interceptors: [routeErrors] })
  let host = ''

  const send = (res: ServerResponse, status: number) => void res.writeHead(status).end()

  async function onRequest(req: IncomingMessage, res: ServerResponse) {
    if (req.headers.host !== host) return send(res, 403)
    const origin = req.headers.origin
    if (origin !== undefined) {
      if (!origins.has(origin)) return send(res, 403)
      res.setHeader('Access-Control-Allow-Origin', origin)
      res.setHeader('Vary', 'Origin')
    }
    if (req.method === 'OPTIONS') {
      if (origin === undefined) return send(res, 403)
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST')
      res.setHeader('Access-Control-Allow-Headers', 'authorization, content-type, last-event-id')
      res.setHeader('Access-Control-Max-Age', '600')
      return send(res, 204)
    }
    const given = req.headers.authorization
    if (given === undefined || !timingSafeEqual(digest(given), expected)) return send(res, 401)

    if (req.method === 'GET' && req.url === '/health') {
      const health = await local.engine.health()
      res.writeHead(200, { 'content-type': 'application/json' })
      return void res.end(JSON.stringify(health))
    }
    const { matched } = await handler.handle(req, res, { prefix: '/rpc', context })
    if (!matched) send(res, 404)
  }

  const server = createServer((req, res) => {
    onRequest(req, res).catch((error: unknown) => {
      // Reached only by a failure outside oRPC (GET /health's route error, or the server itself): a bare 500, the
      // cause in the log only.
      log.error('a request failed', { error: error instanceof Error ? error.message : String(error) })
      if (!res.headersSent) send(res, 500)
      else res.destroy()
    })
  })

  return new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', () => {
      const port = (server.address() as AddressInfo).port
      host = `127.0.0.1:${port}`
      resolve({
        port,
        server,
        close: () =>
          new Promise<void>((done) => {
            server.closeAllConnections()
            server.close(() => done())
          }),
      })
    })
  })
}
