import type * as React from 'react'

import type { Mode } from '@/demo/m4'
import { useDesk } from '@/features/desk/desk-context'
import { cn } from '@/lib/utils'

import { AgentFailed, NoAgents } from './agent-states'
import { Composer } from './composer'
import { DispatchThread } from './dispatch'
import type { Presence } from './presence'
import type { AgentRun, Choice } from './use-agent-run'

/**
 * The agent panel. The factory sends each module a team, so the panel is its threads (dispatch.tsx): the driver's
 * thread by default, each helper's, and the team's. Before there's an agent to talk to, it says why, with what to do.
 */
export function AgentStream({
  mode,
  run,
  presence,
  onDecide,
  tools,
  chip,
  className,
}: {
  mode: Mode
  run: AgentRun
  /** what the driver is doing, in words */
  presence: Presence
  onDecide: (c: Choice) => void
  /** under the input's text: who drives */
  tools: React.ReactNode
  /** who you're talking to, for the screens with no thread yet */
  chip?: React.ReactNode
  className?: string
}) {
  const { demo, roles, agents } = useDesk()
  const driver = roles.driver
  const tool = agents.find((a) => a.name === driver)?.tool

  if (demo !== 'no-agents' && demo !== 'agent-failed')
    return (
      <DispatchThread
        mode={mode}
        run={run}
        presence={presence}
        onDecide={onDecide}
        tools={tools}
        className={className}
      />
    )

  return (
    <section
      aria-label="Agent"
      data-glass-surface="clear"
      data-slot="panel"
      className={cn('flex min-h-0 flex-col bg-card', className)}
    >
      <h2 className="sr-only">Agent</h2>
      <div className="flex-1 p-4">
        {demo === 'no-agents' ? <NoAgents /> : <AgentFailed name={driver} tool={tool ?? 'Its tool'} />}
      </div>
      <Composer placeholder={`Ask ${driver} about this module`} lead={chip} tools={tools} />
    </section>
  )
}
