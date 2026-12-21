// The engine API's gates and errors (syllabus Lesson 6, expected failures): it listens on 127.0.0.1 only; a request
// needs the token, the right Host and, from a browser, the app's origin; errors reach the UI as the contract's codes,
// never as stack traces; and the router serves exactly the contract.
import { request } from 'node:http'
import { contract, CONTRACT_VERSION, errorCatalog, errorCodes, type Contract } from '@avel/engine-contract'
import { createORPCClient, ORPCError } from '@orpc/client'
import { RPCLink } from '@orpc/client/fetch'
import type { ContractRouterClient } from '@orpc/contract'
import { ValidationError } from '@orpc/server'
import { afterAll, afterEach, describe, expect, it } from 'vitest'
import { openDatabase } from '../db/db.ts'
import { testClock } from '../kernel/clock.ts'
import { createCtx } from '../kernel/ctx.ts'
import { createLogger } from '../kernel/logger.ts'
import { appError } from '../kernel/result.ts'
import { toContractError, toWireError } from './errors.ts'
import { os, router, type ApiContext, type Router } from './router.ts'
import { APP_ORIGINS, DEV_ORIGINS, startServer, type RunningServer } from './server.ts'

const TOKEN = 'a'.repeat(64)
const running: RunningServer[] = []
afterEach(async () => {
  for (const r of running.splice(0)) await r.close()
})

/** One context for every server here: the routes under test never write, so they can share a database. */
const shared: ApiContext = {
  ctx: createCtx(openDatabase(':memory:'), testClock()),
  version: '0.1.0',
  factoryToken: false,
}
afterAll(() => shared.ctx.db.close())

async function serve(options: { context?: ApiContext; origins?: readonly string[]; router?: Router } = {}) {
  const lines: string[] = []
  const r = await startServer({
    apiToken: TOKEN,
    router: options.router ?? router,
    context: options.context ?? shared,
    origins: options.origins ?? APP_ORIGINS,
    log: createLogger(testClock(), (line) => lines.push(line)),
  })
  running.push(r)
  return { ...r, logged: () => lines.join('\n') }
}

/** A raw request, so a test can set Host and Origin as a browser or another program would. */
function raw(
  port: number,
  options: { method?: string; path?: string; headers?: Record<string, string>; body?: string } = {},
): Promise<{ status: number; headers: Record<string, string | string[] | undefined>; body: string }> {
  return new Promise((resolve, reject) => {
    const req = request(
      {
        host: '127.0.0.1',
        port,
        method: options.method ?? 'GET',
        path: options.path ?? '/health',
        headers: { host: `127.0.0.1:${port}`, ...options.headers },
      },
      (res) => {
        let body = ''
        res.on('data', (chunk: Buffer) => (body += chunk.toString()))
        res.on('end', () => resolve({ status: res.statusCode ?? 0, headers: res.headers, body }))
      },
    )
    req.on('error', reject)
    req.end(options.body)
  })
}

const authorized = { authorization: `Bearer ${TOKEN}` }

function client(port: number, token = TOKEN): ContractRouterClient<Contract> {
  return createORPCClient(
    new RPCLink({ url: `http://127.0.0.1:${port}/rpc`, headers: { authorization: `Bearer ${token}` } }),
  )
}

describe('the server', () => {
  it('listens on 127.0.0.1 only, on a port the system picks', async () => {
    const { server, port } = await serve()
    expect(server.address()).toMatchObject({ address: '127.0.0.1', family: 'IPv4', port })
    expect(port).toBeGreaterThan(0)
  })

  it('answers engine.health through the contract, and GET /health the same', async () => {
    const { port } = await serve({ context: { ...shared, factoryToken: true } })
    const health = await client(port).engine.health()
    expect(health).toEqual({ engine: 'avel-engine', version: '0.1.0', contract: CONTRACT_VERSION, factoryToken: true })
    const plain = await raw(port, { headers: authorized })
    expect(plain.status).toBe(200)
    expect(JSON.parse(plain.body)).toEqual(health)
  })

  it('refuses a request without the token, with a wrong one, or in another scheme', async () => {
    const { port } = await serve()
    expect((await raw(port)).status).toBe(401)
    expect((await raw(port, { headers: { authorization: `Bearer ${'b'.repeat(64)}` } })).status).toBe(401)
    expect((await raw(port, { headers: { authorization: 'Bearer short' } })).status).toBe(401)
    expect((await raw(port, { headers: { authorization: `Token ${TOKEN}` } })).status).toBe(401)
    await expect(client(port, 'b'.repeat(64)).engine.health()).rejects.toMatchObject({ status: 401 })
  })

  it('refuses a Host other than 127.0.0.1:<port>, even with the token (DNS rebinding)', async () => {
    const { port } = await serve()
    for (const host of [`localhost:${port}`, `evil.example:${port}`, '127.0.0.1', `127.0.0.1:${port + 1}`]) {
      expect((await raw(port, { headers: { ...authorized, host } })).status).toBe(403)
    }
  })

  it("lets the app's own origins in, and no other page, even with the token", async () => {
    const { port } = await serve()
    for (const origin of APP_ORIGINS) {
      const res = await raw(port, { headers: { ...authorized, origin } })
      expect(res.status).toBe(200)
      expect(res.headers['access-control-allow-origin']).toBe(origin)
    }
    for (const origin of ['https://evil.example', 'null', ...DEV_ORIGINS]) {
      const res = await raw(port, { headers: { ...authorized, origin } })
      expect(res.status).toBe(403)
      expect(res.headers['access-control-allow-origin']).toBeUndefined()
    }
  })

  it('lets Vite in only when started for development', async () => {
    const { port } = await serve({ origins: [...APP_ORIGINS, ...DEV_ORIGINS] })
    expect((await raw(port, { headers: { ...authorized, origin: DEV_ORIGINS[0] } })).status).toBe(200)
  })

  it("answers a preflight only from the app's origins, and with nothing but the headers it allows", async () => {
    const { port } = await serve()
    const ok = await raw(port, {
      method: 'OPTIONS',
      path: '/rpc/engine/health',
      headers: { origin: APP_ORIGINS[1] },
    })
    expect(ok.status).toBe(204)
    expect(ok.headers['access-control-allow-origin']).toBe(APP_ORIGINS[1])
    expect(ok.headers['access-control-allow-headers']).toBe('authorization, content-type, last-event-id')
    expect(ok.body).toBe('')
    expect((await raw(port, { method: 'OPTIONS', headers: { origin: 'https://evil.example' } })).status).toBe(403)
    expect((await raw(port, { method: 'OPTIONS' })).status).toBe(403)
  })

  it('answers 404 for a path it does not serve', async () => {
    const { port } = await serve()
    expect((await raw(port, { path: '/rpc/nothing/here', method: 'POST', headers: authorized })).status).toBe(404)
    expect((await raw(port, { path: '/', headers: authorized })).status).toBe(404)
  })

  it('answers a body it cannot read with BAD_INPUT, not an oRPC code', async () => {
    const { port, logged } = await serve()
    for (const body of ['{', 'not json']) {
      const res = await raw(port, {
        method: 'POST',
        path: '/rpc/engine/health',
        headers: { ...authorized, 'content-type': 'application/json' },
        body,
      })
      expect(res.status).toBe(400)
      expect(JSON.parse(res.body)).toMatchObject({
        json: { code: 'BAD_INPUT', status: 400, data: { retryable: false } },
      })
    }
    expect(logged()).toContain('a request could not be read')
    expect(logged()).not.toContain('not json')
  })

  it('turns a bug into INTERNAL: the UI gets the code, the log gets the cause', async () => {
    const broken = os.router({
      ...router,
      engine: {
        health: os.engine.health.handler(() => {
          throw new Error('SELECT secret_column FROM somewhere')
        }),
      },
    })
    const { port, logged } = await serve({ router: broken })
    const error = await client(port)
      .engine.health()
      .then(
        () => null,
        (e: unknown) => e,
      )
    expect(error).toBeInstanceOf(ORPCError)
    expect(error).toMatchObject({ code: 'INTERNAL', status: 500, data: { retryable: false } })
    expect(JSON.stringify(error)).not.toContain('secret_column')
    expect((error as ORPCError<string, unknown>).message).toBe(errorCatalog.INTERNAL.message)
    expect(logged()).toContain('secret_column')

    // GET /health takes the same route, with the same handling
    const before = logged().length
    const plain = await raw(port, { headers: authorized })
    expect(plain.status).toBe(500)
    expect(plain.body).toBe('')
    expect(logged().slice(before)).toContain('"route":"engine.health"')
  })
})

describe('errors', () => {
  it("send a module's AppError with its code, status, message, retryable and details", () => {
    for (const code of errorCodes) {
      const wire = toWireError(appError(code, `about ${code}`, { retryable: true, details: { id: 'x' } }))
      expect(wire).toMatchObject({
        code,
        status: errorCatalog[code].status,
        message: `about ${code}`,
        data: { retryable: true, details: { id: 'x' } },
      })
    }
  })

  it('turn a validation failure into BAD_INPUT with the issues', () => {
    const thrown = new ORPCError('BAD_REQUEST', {
      cause: new ValidationError({
        message: 'Input validation failed',
        issues: [{ message: 'Expected a number', path: ['page', { key: 'size' }] }],
        data: undefined,
      }),
    })
    const bugs: unknown[] = []
    expect(toContractError(thrown, (b) => bugs.push(b))).toMatchObject({
      code: 'BAD_INPUT',
      status: 400,
      data: { retryable: false, details: { issues: [{ path: 'page.size', message: 'Expected a number' }] } },
    })
    expect(bugs).toEqual([])
  })

  it("pass a contract error through, and treat oRPC's own codes and plain throws as bugs", () => {
    const bugs: unknown[] = []
    const notFound = toWireError(appError('NOT_FOUND', 'No such session'))
    expect(toContractError(notFound, (b) => bugs.push(b))).toBe(notFound)
    expect(toContractError(new ORPCError('INTERNAL_SERVER_ERROR'), (b) => bugs.push(b)).code).toBe('INTERNAL')
    expect(toContractError(new Error('boom'), (b) => bugs.push(b)).code).toBe('INTERNAL')
    expect(bugs).toHaveLength(2)
  })
})

describe('the contract', () => {
  /** Every leaf's path in a nested object of routes. */
  const leaves = (node: object, prefix: string[] = []): string[] =>
    Object.entries(node).flatMap(([key, value]) =>
      value && typeof value === 'object' && !('~orpc' in value)
        ? leaves(value as object, [...prefix, key])
        : [[...prefix, key].join('.')],
    )

  it('is served route for route by the router', () => {
    expect(leaves(router).sort()).toEqual(leaves(contract).sort())
  })
})
