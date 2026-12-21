import type { Event } from '@avel/engine-contract'
import { isTauri } from '@tauri-apps/api/core'
import { useEffect, useState } from 'react'

import { engineClient } from './connection'
import { type EngineFailure, readFailure } from './errors'
import { applyEvents, type LiveView, startView, watch } from './live'

// The engine's current session, followed live while the desk is open (and switched when another opens). Events are
// folded in batches, so a long log replays in a few renders. In a browser there's no engine and the desk runs
// on demo data. Unmounting aborts the stream, so the engine lets go of it.

export type Live =
  /** a browser: no engine, demo data */
  | { state: 'off' }
  | { state: 'connecting' }
  /** the engine is there with no session open */
  | { state: 'none' }
  | { state: 'live'; view: LiveView; reconnecting: boolean }
  | { state: 'failed'; failure: EngineFailure }

/** How long events gather before the desk folds them in: one render per batch, not one per event. */
const BATCH_MS = 50

export function useLiveSession(): Live {
  const [live, setLive] = useState<Live>(() => (isTauri() ? { state: 'connecting' } : { state: 'off' }))
  useEffect(() => {
    const pending = engineClient()
    if (!pending) return
    const stop = new AbortController()
    const { signal } = stop
    let batch: Event[] = []
    let timer: ReturnType<typeof setTimeout> | undefined
    const flush = () => {
      timer = undefined
      const events = batch
      batch = []
      setLive((l) => (l.state === 'live' ? { ...l, view: applyEvents(l.view, events) } : l))
    }
    void pending
      .then((client) =>
        watch(
          client,
          {
            session: (s) => {
              batch = []
              setLive(s ? { state: 'live', view: startView(s), reconnecting: false } : { state: 'none' })
            },
            event: (e) => {
              batch.push(e)
              timer ??= setTimeout(flush, BATCH_MS)
            },
            status: (s) =>
              setLive((l) => {
                if (s.state === 'failed') return { state: 'failed', failure: s.failure }
                if (l.state === 'live') return { ...l, reconnecting: s.state === 'reconnecting' }
                return s.state === 'reconnecting' ? { state: 'connecting' } : l
              }),
          },
          signal,
        ),
      )
      .catch((e: unknown) => {
        if (!signal.aborted) setLive({ state: 'failed', failure: readFailure(e) })
      })
    return () => {
      stop.abort()
      clearTimeout(timer)
    }
  }, [])
  return live
}
