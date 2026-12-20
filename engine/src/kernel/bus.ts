// The event bus: "something new happened under this key", to wake whoever is waiting. It carries no data; whoever
// wakes reads the database, so a missed or doubled wake-up can delay a reader but never make it skip or repeat.

export type Waiter = { readonly promise: Promise<void>; readonly cancel: () => void }

export type Bus = {
  /** Wakes everyone waiting on `key`. Call it after the change has committed. */
  readonly notify: (key: string) => void
  /** A promise for the next notify on `key`. Take it before reading, so a change in between isn't missed. */
  readonly waiter: (key: string, signal?: AbortSignal) => Waiter
}

export function createBus(): Bus {
  const waiting = new Map<string, Set<() => void>>()
  return {
    notify(key) {
      const wake = waiting.get(key)
      waiting.delete(key)
      for (const done of wake ?? []) done() // each removes itself; a Set allows that mid-loop
    },
    waiter(key, signal) {
      let resolve!: () => void
      const promise = new Promise<void>((r) => (resolve = r))
      const set = waiting.get(key) ?? new Set()
      waiting.set(key, set)
      // However it ends (woken, cancelled or aborted), it lets go of everything: a long subscription wakes many times.
      const done = () => {
        set.delete(done)
        if (set.size === 0 && waiting.get(key) === set) waiting.delete(key)
        signal?.removeEventListener('abort', done)
        resolve()
      }
      set.add(done)
      signal?.addEventListener('abort', done, { once: true })
      return { promise, cancel: done }
    },
  }
}
