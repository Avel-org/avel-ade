import { useCallback, useEffect, useState } from 'react'

import { M4 } from '@/demo/m4'

// A demo of an Agent-drives run: checkpoints 1 and 2 are done, 3 waits on your decision, 4 runs once you answer and
// finishes a few seconds later. Pause holds it where it is.
export type StepState = 'done' | 'live' | 'waiting' | 'next'
export type Choice = 'safe' | 'risky'

export interface AgentRun {
  steps: StepState[]
  choice: Choice | null
  paused: boolean
  finished: boolean
}

export function useAgentRun() {
  const [choice, setChoice] = useState<Choice | null>(null)
  const [paused, setPaused] = useState(false)
  const [finished, setFinished] = useState(false)

  useEffect(() => {
    if (!choice || paused || finished) return
    const t = setTimeout(() => setFinished(true), 2500)
    return () => clearTimeout(t)
  }, [choice, paused, finished])

  const at = M4.decision.at // 1-based
  const steps: StepState[] = M4.plan.map((_, i) => {
    const n = i + 1
    if (n < at) return 'done'
    if (n === at) return choice ? 'done' : 'waiting'
    if (n === at + 1) return finished ? 'done' : choice ? 'live' : 'next'
    return 'next'
  })

  const run: AgentRun = { steps, choice, paused, finished }
  return {
    run,
    decide: useCallback((c: Choice) => setChoice(c), []),
    togglePause: useCallback(() => setPaused((p) => !p), []),
  }
}
