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
import { toContractError } from './errors.ts'
import { router as engineRouter, type ApiContext, type Router } from './router.ts'

/** The app's own origins: Tauri's webview on macOS and Linux, and on Windows. */
export const APP_ORIGINS = ['tauri://localhost', 'http://tauri.localhost', 'https://tauri.localhost'] as const
/** Vite, when the shell runs the UI in development (`--dev`). */
export const DEV_ORIGINS = ['http://localhost:1420'] as const

export type ServerOptions = {
  readonly apiToken: string
  readonly context: ApiContext
  readonly origins: readonly string[]
  readonly log: Logger
  /** The routes. Tests pass their own, built from the same contract; the engine uses `router`. */
  readonly router?: Router
  /** 0 lets the system pick, which is what the engine does. */
  readonly port?: number
}

export type RunningServer = {
  readonly port: number
  readonly server: Server
  close(): Promise<void>
}

const digest = (text: string) => createHash('sha256').update(text).digest()

export function startServer(options: ServerOptions): Promise<RunningServer> {
  const expected = digest(`Bearer ${options.apiToken}`)
  const origins = new Set(options.origins)
  const router = options.router ?? engineRouter
  const handler = new RPCHandler(router, {
    clientInterceptors: [
      async ({ next, path }) => {
        try {
          return await next()
        } catch (thrown) {
          throw toContractError(thrown, (bug) =>
            options.log.error('a route failed', {
              route: path.join('.'),
              error: bug instanceof Error ? (bug.stack ?? bug.message) : String(bug),
            }),
          )
        }
      },
    ],
  })
  const local = createRouterClient(router, { context: options.context })
  let port = 0

  const refuse = (res: ServerResponse, status: number) => void res.writeHead(status).end()

  async function onRequest(req: IncomingMessage, res: ServerResponse) {
    if (req.headers.host !== `127.0.0.1:${port}`) return refuse(res, 403)
    const origin = req.headers.origin
    if (origin !== undefined) {
      if (!origins.has(origin)) return refuse(res, 403)
      res.setHeader('Access-Control-Allow-Origin', origin)
      res.setHeader('Vary', 'Origin')
    }
    if (req.method === 'OPTIONS') {
      if (origin === undefined) return refuse(res, 403)
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST')
      res.setHeader('Access-Control-Allow-Headers', 'authorization, content-type, last-event-id')
      res.setHeader('Access-Control-Max-Age', '600')
      return refuse(res, 204)
    }
    const given = req.headers.authorization
    if (given === undefined || !timingSafeEqual(digest(given), expected)) return refuse(res, 401)

    if (req.method === 'GET' && req.url === '/health') {
      const health = await local.engine.health()
      res.writeHead(200, { 'content-type': 'application/json' })
      return void res.end(JSON.stringify(health))
    }
    const { matched } = await handler.handle(req, res, { prefix: '/rpc', context: options.context })
    if (!matched) refuse(res, 404)
  }

  const server = createServer((req, res) => {
    onRequest(req, res).catch((error: unknown) => {
      // Only reachable if the server itself fails, outside any route: a bare 500, the cause in the log only.
      options.log.error('a request failed', { error: error instanceof Error ? error.message : String(error) })
      if (!res.headersSent) refuse(res, 500)
      else res.destroy()
    })
  })

  return new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(options.port ?? 0, '127.0.0.1', () => {
      port = (server.address() as AddressInfo).port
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
