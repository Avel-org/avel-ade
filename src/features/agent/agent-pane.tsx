import { ChevronDown, ChevronUp, ShieldCheck, Users, X } from 'lucide-react'
import { useState } from 'react'

import { moodOf } from '@/components/brand/agent-character'
import { AgentAvatar } from '@/components/brand/avatar'
import { ProviderIcon } from '@/components/brand/provider-icon'
import { Button } from '@/components/ui/button'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { type Mode, M4 } from '@/demo/m4'
import type { DeskState } from '@/demo/states'
import type { AgentRun, Choice } from './use-agent-run'

import { AdvisorReview, ReviewCard } from './advisor'
import { useDesk } from '@/features/desk/desk-context'
import { AgentFailed, NoAgents, Recovering } from './agent-states'
import { AgentPlan } from './agent-plan'
import { Composer } from './composer'
import { Panel } from '@/components/panel'
import { AvelA, LedRing, PresencePill } from '@/components/presence'
import { AgentKeypad } from './agent-keypad'
import type { Presence } from './presence'

function Steps() {
  return (
    <div className="border-l border-line-row pl-4">
      <dl className="grid grid-cols-[auto_1fr_auto] gap-x-4 gap-y-2.5 text-ui">
        {M4.steps.map((s) => (
          <div key={s.verb + s.what} className="contents">
            <dt className="text-muted-foreground">{s.verb}</dt>
            <dd className="truncate font-mono">{s.what}</dd>
            <dd className="text-right text-muted-foreground">
              {s.diff ? <span className="mr-1.5 text-ok-foreground">{s.diff}</span> : null}
              {s.note}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  )
}

function Boundary() {
  const { boundary, setBoundary } = useDesk()
  const answer = boundary === 'open' ? null : boundary
  const setAnswer = setBoundary
  return (
    <section aria-labelledby="fence-h" className="space-y-2 rounded-lg p-3 shadow-raised">
      <h3 id="fence-h" className="flex items-center gap-2 font-semibold">
        <ShieldCheck aria-hidden="true" className="size-4" />
        <span>
          Iyo tried to edit <span className="font-mono">{M4.boundary.file}</span>
        </span>
      </h3>
      <p className="text-ui leading-5 text-foreground-2">
        <span className="text-destructive-foreground">Refused at {M4.boundary.at}.</span> It’s outside{' '}
        <span className="font-mono">{M4.owned}</span>. {M4.boundary.why}
      </p>
      {answer ? (
        <p className="text-ui text-muted-foreground">
          {answer === 'kept' ? 'Kept refused.' : 'Allowed to read that one file, once.'}
        </p>
      ) : (
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => setAnswer('kept')}>Keep it refused</Button>
          <Button onClick={() => setAnswer('allowed')}>Let it read that file</Button>
        </div>
      )}
    </section>
  )
}

/** The words after the run's command: what the driver is doing now. */
function runSays(run: AgentRun, driving: boolean, demo?: DeskState) {
  if (demo === 'recovering') return 'stopped, recovering'
  if (demo === 'lease-lost') return 'paused, not your lease'
  if (!driving) return 'running'
  if (run.paused) return 'paused'
  if (run.finished) return 'passed'
  return run.choice ? 'running' : 'stopped, waiting on you'
}

export function AgentPane({
  mode,
  run,
  presence,
  onDecide,
  onClose,
  className,
}: {
  mode: Mode
  run: AgentRun
  /** what the driver is doing, for the A and its pill (presenceOf) */
  presence: Presence
  onDecide: (c: Choice) => void
  onClose: () => void
  className?: string
}) {
  const { demo, roles, agents } = useDesk()
  const viaOf = (name: string) => agents.find((a) => a.name === name)?.via ?? ''
  const noAgents = demo === 'no-agents'
  const recovering = demo === 'recovering'
  const driving = mode === 'agent'
  const [tab, setTab] = useState<'driver' | 'advisor'>('driver')
  const shown = roles.advisor ? tab : 'driver' // with no advisor, there's only the driver's tab
  const advisor = shown === 'advisor'
  const mood = moodOf(presence.state)
  const [asked, setAsked] = useState<number>() // counts sends: each one makes the character hop

  return (
    <Panel
      className={className}
      data-glass-surface="clear"
      data-glass-sheet=""
      heading="Agents"
      aria-label="Agent"
      actions={
        <>
          <AgentKeypad align="end">
            <Button variant="ghost" size="icon-sm" aria-label="Driver and advisor" title="Driver and advisor">
              <Users />
            </Button>
          </AgentKeypad>
          <Button variant="ghost" size="icon-sm" aria-label="Close the agent pane" onClick={onClose}>
            <X />
          </Button>
        </>
      }
    >
      {noAgents ? (
        <NoAgents />
      ) : demo === 'agent-failed' ? (
        <AgentFailed name={roles.driver} tool={agents.find((a) => a.name === roles.driver)?.tool ?? 'Its tool'} />
      ) : (
        <>
          <Tabs value={shown} onValueChange={(v) => setTab(v as typeof tab)} className="min-h-0 flex-1">
            {/* The driver and the advisor share the pane: the advisor's review also lands as a card in the driver's thread. */}
            <TabsList aria-label="Agents on this module" className="h-10 shrink-0 border-b border-line-row px-1">
              <TabsTrigger value="driver" title={`${roles.driver} · ${viaOf(roles.driver)}`}>
                <AgentAvatar name={roles.driver} size={16} mood={mood} /> {roles.driver}{' '}
                <span className="text-xs text-muted-foreground">driver</span>
              </TabsTrigger>
              {roles.advisor ? (
                <TabsTrigger value="advisor" title={`${roles.advisor} · ${viaOf(roles.advisor)}`}>
                  <AgentAvatar name={roles.advisor} size={16} /> {roles.advisor}{' '}
                  <span className="text-xs text-muted-foreground">advisor</span>
                </TabsTrigger>
              ) : null}
            </TabsList>

            <TabsContent value="driver" className="flex min-h-0 flex-col">
              <ScrollArea className="flex-1">
                <div className="space-y-4 p-3">
                  <div className="flex items-center gap-3">
                    <AvelA state={presence.state} size={52} />
                    <div className="min-w-0 space-y-1.5">
                      <PresencePill state={presence.state}>{presence.text}</PresencePill>
                      <p className="truncate text-xs text-muted-foreground">
                        <span className="font-mono">{M4.run}</span> · {runSays(run, driving, demo)}
                      </p>
                    </div>
                  </div>

                  {recovering ? <Recovering /> : null}

                  {driving ? (
                    <AgentPlan run={run} onDecide={onDecide} />
                  ) : recovering ? null : (
                    <p className="text-foreground-2">Watching the tests. It has a 2-line suggestion for you.</p>
                  )}

                  <Collapsible defaultOpen={!driving} className="group/conv space-y-4">
                    <CollapsibleTrigger className="flex items-center gap-2 rounded-md font-medium text-foreground-2 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50">
                      <ChevronDown
                        aria-hidden="true"
                        className="size-4 transition-transform group-data-[state=closed]/conv:-rotate-90"
                      />
                      Conversation
                    </CollapsibleTrigger>
                    <CollapsibleContent className="space-y-4">
                      <p className="ml-auto w-fit max-w-[85%] rounded-lg bg-accent px-3 py-2">
                        Why does 24h + 1 min still get refunded?
                      </p>
                      <p className="flex items-center gap-2">
                        <AgentAvatar name="Iyo" size={24} mood={mood} />
                        <b className="font-semibold">Iyo</b>
                        <span className="text-muted-foreground">worked for 41 s</span>
                      </p>
                      <Steps />
                      <p className="leading-6 text-foreground-2">
                        canRefund compares calendar days on the server’s UTC clock. 23:00 in Chicago is already the next
                        day in UTC, so 24h + 1 min still lands on the same day. Comparing exact times fixes it.
                      </p>
                      <ReviewCard onOpen={() => setTab('advisor')} />
                      <Boundary />
                    </CollapsibleContent>
                  </Collapsible>
                </div>
              </ScrollArea>
            </TabsContent>

            <TabsContent value="advisor" className="flex min-h-0 flex-col">
              <ScrollArea className="flex-1">
                <div className="p-3">
                  <AdvisorReview />
                </div>
              </ScrollArea>
            </TabsContent>
          </Tabs>

          <Composer
            placeholder={
              advisor
                ? 'Ask Brennan about his review'
                : driving
                  ? 'Tell Iyo what to change'
                  : 'Ask Iyo about this module'
            }
            prompts={advisor ? ['Why add the 23:59 test?', 'What did you not check?'] : M4.prompts}
            onSend={() => setAsked((n) => (n ?? 0) + 1)}
            agentKey={
              <AgentKeypad side="top">
                <Button
                  aria-label={`Talking to ${advisor ? roles.advisor : roles.driver}. Choose the driver and advisor`}
                  className="gap-1 pr-2 pl-0.5 text-ui font-normal hover:bg-accent has-[>svg:last-child]:pr-2"
                >
                  <LedRing state={advisor ? 'idle' : presence.state} size={30}>
                    <AgentAvatar
                      name={(advisor ? roles.advisor : roles.driver) ?? undefined}
                      size={20}
                      mood={advisor ? 'idle' : mood}
                      hop={asked}
                    />
                  </LedRing>
                  {advisor ? roles.advisor : roles.driver}
                  <ProviderIcon
                    tool={agents.find((a) => a.name === (advisor ? roles.advisor : roles.driver))?.tool}
                    size={12}
                    className="ml-0.5 text-muted-foreground"
                  />
                  <ChevronUp aria-hidden="true" className="size-3.5 text-muted-foreground" />
                </Button>
              </AgentKeypad>
            }
          />
        </>
      )}
    </Panel>
  )
}
