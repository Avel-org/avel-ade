// The logger. One JSON line per entry, to a sink the engine chooses. Anything that looks like a secret is redacted
// before it's written, at any depth, so logging a whole object can't leak a token.

import type { Clock } from './clock.ts'

export type LogLevel = 'debug' | 'info' | 'warn' | 'error'
export type Logger = Record<LogLevel, (message: string, fields?: Record<string, unknown>) => void>

const SECRET_KEY = /token|password|passphrase|secret|authorization|cookie|private.?key|api.?key|credential/i
export const REDACTED = '[redacted]'

export function redact(value: unknown, depth = 0): unknown {
  if (depth > 8) return '[too deep]'
  if (Array.isArray(value)) return value.map((v) => redact(v, depth + 1))
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).map(([k, v]) => [k, SECRET_KEY.test(k) ? REDACTED : redact(v, depth + 1)]),
    )
  }
  return value
}

export function createLogger(
  clock: Clock,
  write: (line: string) => void = (line) => process.stderr.write(`${line}\n`),
): Logger {
  const log =
    (level: LogLevel) =>
    (message: string, fields: Record<string, unknown> = {}) =>
      write(JSON.stringify({ at: new Date(clock.now()).toISOString(), level, message, ...(redact(fields) as object) }))
  return { debug: log('debug'), info: log('info'), warn: log('warn'), error: log('error') }
}
