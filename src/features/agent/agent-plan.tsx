import { useState } from 'react'

import { Button } from '@/components/ui/button'
import { M4 } from '@/demo/m4'
import type { AgentRun, Choice, StepState } from './use-agent-run'
import { cn } from '@/lib/utils'
import { Beam } from '@/components/beam'
import { ConfirmOneWay } from './confirm-one-way'

const said: Record<StepState, string> = { done: 'done', live: 'running', waiting: 'waiting on you', next: 'next' }

/** A small toggle switch per checkpoint: off until the agent finishes it. Its state is in the words beside it too. */
function Switch({ state }: { state: StepState }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'relative mt-0.5 inline-block h-4 w-7 shrink-0 rounded-full shadow-inset transition-colors',
        state === 'done' ? 'bg-ok/70' : 'bg-well',
        state === 'waiting' && 'ring-[1.5px] ring-needs',
      )}
    >
      <i
        className={cn(
          'absolute top-0.5 size-3 rounded-full bg-slider shadow-key transition-transform',
          // Running, the switch sits half-thrown: in progress, said without a pulse.
          state === 'done' ? 'translate-x-3.5' : state === 'live' ? 'translate-x-2' : 'translate-x-0.5',
        )}
      />
    </span>
  )
}

/**
 * Agent drives: the run's plan as a checklist of switches, and the decision that stops it. The decision is the only
 * place on the screen the accent appears, because it's the only thing waiting on you.
 */
export function AgentPlan({ run, onDecide }: { run: AgentRun; onDecide: (c: Choice) => void }) {
  const done = run.steps.filter((s) => s === 'done').length
  const d = M4.decision
  const [confirming, setConfirming] = useState(false)
  return (
    <section aria-labelledby="plan-h" className="space-y-3">
      <h3 id="plan-h" className="flex items-baseline justify-between text-sm font-semibold">
        Plan
        <span className="text-xs font-normal text-muted-foreground">
          {run.finished ? 'all 4 done · ready for pre-flight' : `${done} of ${M4.plan.length} done`}
          {run.paused ? ' · paused' : ''}
        </span>
      </h3>
      <ol className="space-y-2.5">
        {M4.plan.map((step, i) => {
          const st = run.steps[i]
          return (
            <li key={step.label} className="flex gap-3 text-ui leading-5">
              <Switch state={st} />
              <span className="min-w-0 flex-1">
                <span className={cn('block', st === 'next' && 'text-muted-foreground')}>
                  {i + 1}. {step.label}
                </span>
                <span
                  className={cn(
                    'block text-xs',
                    st === 'waiting' ? 'font-medium text-needs-foreground' : 'text-muted-foreground',
                  )}
                >
                  {said[st]}
                  {st === 'done' && i + 1 === d.at && run.choice
                    ? ` · you chose ${run.choice === 'safe' ? d.safe.toLowerCase() : 'date-fns'}`
                    : ` · ${step.note}`}
                </span>
              </span>
            </li>
          )
        })}
      </ol>

      {run.choice ? null : (
        // The ring says it waits on you; in Signal a slow beam on its edge adds the pull of attention.
        <Beam state="waiting" className="block w-full rounded-lg">
          <section
            aria-labelledby="gate-h"
            className="space-y-3 rounded-lg p-3 shadow-raised ring-[1.5px] ring-needs outline-4 outline-needs/12 ring-inset"
          >
            <p className="text-xs font-medium text-needs-foreground">
              Waiting on you · checkpoint {d.at} of {M4.plan.length}
            </p>
            <h4 id="gate-h" className="font-semibold">
              {d.title}
            </h4>
            <p className="text-ui leading-5 text-foreground-2">{d.why}</p>
            <p className="text-xs text-muted-foreground">
              A new dependency can’t be undone automatically · also on your phone
            </p>
            <div className="flex flex-wrap gap-2">
              <Button variant="destructive" onClick={() => setConfirming(true)}>
                {d.risky}…
              </Button>
              <Button variant="needs" onClick={() => onDecide('safe')}>
                {d.safe}
              </Button>
            </div>
          </section>
        </Beam>
      )}
      <ConfirmOneWay
        open={confirming}
        onOpenChange={setConfirming}
        title="Add date-fns 4.1?"
        what="Iyo will add a new dependency to the project."
        confirm={d.risky}
        onConfirm={() => onDecide('risky')}
      />
    </section>
  )
}
