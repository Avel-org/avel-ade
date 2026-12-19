// The clock. Modules ask `ctx.clock` for the time, never `Date.now()` or `new Date()`, so tests control time.
// Times are whole milliseconds since 1970 UTC in the database, and `Date` inside the engine.

export type Clock = {
  /** Now, in whole milliseconds since 1970 UTC. */
  readonly now: () => number
}

export const systemClock: Clock = { now: () => Date.now() }

export type TestClock = Clock & {
  /** Moves time forward by `ms` and returns the new now. */
  readonly advance: (ms: number) => number
  readonly set: (at: number) => void
}

/** A clock that only moves when told to. Starts at a fixed instant so test output is the same everywhere. */
export function testClock(start = Date.UTC(2026, 11, 19, 12, 0, 0)): TestClock {
  let at = start
  return {
    now: () => at,
    advance: (ms) => (at += ms),
    set: (next) => {
      at = next
    },
  }
}
