import { ArrowUpRight, Check, ChevronRight, Copy, Eye, ListChecks, ShieldCheck, X } from 'lucide-react'
import type * as React from 'react'
import { useEffect, useRef, useState } from 'react'

import { ProviderIcon } from '@/components/brand/provider-icon'
import { Button } from '@/components/ui/button'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { ScrollArea } from '@/components/ui/scroll-area'
import { type Mode, M4 } from '@/demo/m4'
import type { DeskState } from '@/demo/states'
import { useDesk } from '@/features/desk/desk-context'
import { cn } from '@/lib/utils'

import { AdvisorReview } from './advisor'
import { AgentPlan } from './agent-plan'
import { AgentFailed, NoAgents, Recovering } from './agent-states'
import { Composer } from './composer'
import type { Presence } from './presence'
import type { AgentRun, Choice } from './use-agent-run'

/**
 * Where a result came from. Only the factory's rerun makes anything verified; everything run here is local and says so
 * on its block.
 */
function Source({ factory = false }: { factory?: boolean }) {
  return (
    <span className={cn('ml-auto shrink-0 text-xs', factory ? 'text-ok-foreground' : 'text-muted-foreground')}>
      {factory ? 'factory · signed' : 'local · not verified'}
    </span>
  )
}

/**
 * One entry of the conversation, as Warp draws them: every entry has the same shape, an icon in the gutter, then a
 * quiet title line (who or what, a note, where a result came from) and the content. No box: an entry lifts a little
 * only while you point at it.
 */
function Entry({
  icon,
  title,
  meta,
  source,
  children,
  label,
  className,
}: {
  icon: React.ReactNode
  title?: React.ReactNode
  meta?: React.ReactNode
  /** a run or check: where its result came from */
  source?: React.ReactNode
  children?: React.ReactNode
  /** what a screen reader calls the entry */
  label: string
  className?: string
}) {
  return (
    <li aria-label={label} className={cn('group/entry flex gap-3 rounded-lg px-3 py-3', className)}>
      <span aria-hidden="true" className="mt-1 flex size-4 shrink-0 items-center justify-center text-muted-foreground">
        {icon}
      </span>
      <div className="min-w-0 flex-1 space-y-2 text-ui leading-relaxed [&>p]:max-w-[68ch]">
        {title || meta || source ? (
          <p className="flex min-w-0 items-baseline gap-2">
            {title ? <span className="font-medium">{title}</span> : null}
            {meta ? <span className="truncate text-xs text-muted-foreground">{meta}</span> : null}
            {source}
          </p>
        ) : null}
        {children}
      </div>
    </li>
  )
}

/** A small copy key that shows when the pointer is over its entry (or it has focus). */
function CopyKey({ text, what }: { text: string; what: string }) {
  const { notify } = useDesk()
  return (
    <Button
      variant="ghost"
      size="icon-xs"
      aria-label={`Copy ${what}`}
      title={`Copy ${what}`}
      onClick={() => {
        void navigator.clipboard?.writeText(text)
        notify(`Copied ${text}`)
      }}
      className="size-5 text-muted-foreground opacity-0 group-hover/entry:opacity-100 focus-visible:opacity-100 [&_svg]:size-3"
    >
      <Copy />
    </Button>
  )
}

/** A quiet link to where the full result lives. */
function More({ children, onClick }: { children: React.ReactNode; onClick: () => void }) {
  return (
    <Button variant="link" size="inline" className="gap-1 text-xs text-muted-foreground" onClick={onClick}>
      {children}
      <ArrowUpRight aria-hidden="true" className="size-3" />
    </Button>
  )
}

/** What the agent did, folded to one line ("4 steps · +2 −2"); open it for one dim mono line per step. */
function Steps() {
  const [open, setOpen] = useState(false)
  const diff = M4.steps.find((s) => s.diff)?.diff
  return (
    <Collapsible open={open} onOpenChange={setOpen}>
      <CollapsibleTrigger className="flex items-center gap-1.5 rounded-sm text-xs text-muted-foreground outline-none hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50">
        <ChevronRight aria-hidden="true" className={cn('size-3 transition-transform', open && 'rotate-90')} />
        <span>{M4.steps.length} steps</span>
        {diff ? <span className="text-ok-foreground">· {diff}</span> : null}
      </CollapsibleTrigger>
      <CollapsibleContent>
        <dl className="mt-2 grid grid-cols-[auto_1fr_auto] gap-x-4 gap-y-1.5 pl-4.5 font-mono text-xs text-muted-foreground">
          {M4.steps.map((s) => (
            <div key={s.verb + s.what} className="contents">
              <dt>{s.verb}</dt>
              <dd className="truncate text-foreground-2">{s.what}</dd>
              <dd className="text-right">
                {s.diff ? <span className="mr-1.5 text-ok-foreground">{s.diff}</span> : null}
                {s.note}
              </dd>
            </div>
          ))}
        </dl>
      </CollapsibleContent>
    </Collapsible>
  )
}

/** The driver tried to write outside what it owns: refused, and you decide whether it may read that one file. */
function Boundary() {
  const { boundary, setBoundary, roles } = useDesk()
  return (
    <Entry
      label="Boundary"
      icon={<ShieldCheck className="size-4" />}
      title="Blocked a write outside the module"
      meta={M4.boundary.at}
    >
      <p>
        {roles.driver} tried to change <span className="font-mono text-xs">{M4.boundary.file}</span>, which this module
        doesn’t own. {M4.boundary.why}
      </p>
      {boundary === 'open' ? (
        <div className="flex flex-wrap gap-2">
          <Button size="sm" onClick={() => setBoundary('kept')}>
            Keep blocked
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setBoundary('allowed')}>
            Allow read-only
          </Button>
        </div>
      ) : (
        <p className="text-muted-foreground">
          {boundary === 'kept' ? 'Kept blocked.' : 'Allowed to read this file, once.'}
        </p>
      )}
    </Entry>
  )
}

/** The test run the driver is watching: a local result, with the failure that matters. */
function TestRun() {
  const { fixed, showOutput } = useDesk()
  const failing = M4.tests.find((t) => !t.pass)
  const total = M4.tests.length
  return (
    <Entry
      label="Test run"
      icon={
        fixed ? <Check className="size-4 text-ok-foreground" /> : <X className="size-4 text-destructive-foreground" />
      }
      title={
        <span className="inline-flex items-center gap-1">
          <span className="font-mono text-xs">{M4.run}</span>
          <CopyKey text={M4.run} what="the command" />
        </span>
      }
      meta={fixed ? `${total} passed` : `${total - 1} passed · 1 failed`}
      source={<Source />}
    >
      {!fixed && failing ? <p className="text-xs text-foreground-2">{failing.name}</p> : null}
      <More onClick={() => showOutput('tests')}>Open in Tests</More>
    </Entry>
  )
}

/** Pre-flight's result in a few words. */
function preflightSays(p: ReturnType<typeof useDesk>['preflight'], demo?: DeskState) {
  if (demo === 'preflight-error') return 'couldn’t run: nothing was checked'
  if (p.state === 'running') return 'running…'
  if (p.passed) return 'passed · ready to hand back'
  if (p.stale) return 'the code changed since: run it again'
  const failed = p.checks.filter((c) => c.state === 'fail').length
  return `failed · ${failed} check${failed === 1 ? '' : 's'}`
}

/** Pre-flight, once you've run it: what it found, and that it isn't verification. */
function Preflight() {
  const { preflight, showOutput, demo } = useDesk()
  if (preflight.state === 'idle' && demo !== 'preflight-error') return null
  return (
    <Entry
      label="Pre-flight"
      icon={<ListChecks className={cn('size-4', preflight.passed && 'text-ok-foreground')} />}
      title="Pre-flight"
      meta={preflightSays(preflight, demo)}
      source={<Source />}
    >
      <More onClick={() => showOutput('preflight')}>Open in Pre-flight</More>
    </Entry>
  )
}

/** The advisor's review lands in the conversation like everything else; open it for the detail. */
function Review() {
  const { roles } = useDesk()
  const [open, setOpen] = useState(false)
  if (!roles.advisor) return null
  const r = M4.review
  const suggests = r.notes.filter((n) => n.kind === 'Suggests').length
  return (
    <Entry
      label={`${roles.advisor}’s review`}
      icon={<Eye className="size-4" />}
      title={`Review from ${roles.advisor}`}
      meta={`${r.verdict.toLowerCase()} · ${suggests} suggestion${suggests === 1 ? '' : 's'}`}
    >
      <Collapsible open={open} onOpenChange={setOpen}>
        <CollapsibleTrigger asChild>
          <Button variant="link" size="inline" className="text-xs text-muted-foreground">
            {open ? 'Hide review' : 'Show review'}
          </Button>
        </CollapsibleTrigger>
        <CollapsibleContent className="pt-3">
          <AdvisorReview />
        </CollapsibleContent>
      </Collapsible>
    </Entry>
  )
}

/**
 * The agent, as Warp shows it: a stream of blocks in the middle of the window (what you asked, what it did, each run
 * and check marked local or factory-signed) and one input at the bottom, a block of its own (`tools` go under its text).
 */
export function AgentStream({
  mode,
  run,
  presence,
  onDecide,
  tools,
  className,
}: {
  mode: Mode
  run: AgentRun
  /** what the driver is doing, in words */
  presence: Presence
  onDecide: (c: Choice) => void
  /** under the input's text: who drives, who you're talking to */
  tools: React.ReactNode
  className?: string
}) {
  const { demo, roles, agents, preflight } = useDesk()
  const driving = mode === 'agent'
  // Like Warp, the stream opens at its latest block, and follows when a new one lands: gliding there, and only if
  // you were already near the bottom, so reading further up is never yanked away.
  const end = useRef<HTMLDivElement>(null)
  const opened = useRef(false)
  useEffect(() => {
    // Scroll this column only: scrollIntoView would nudge the page's other scrollable parts too.
    const view = end.current?.closest('[data-slot="scroll-area-viewport"]')
    if (!view) return
    const near = view.scrollHeight - view.scrollTop - view.clientHeight < 160
    if (!opened.current) {
      opened.current = true
      view.scrollTop = view.scrollHeight
    } else if (near) {
      const still = matchMedia('(prefers-reduced-motion: reduce)').matches
      view.scrollTo?.({ top: view.scrollHeight, behavior: still ? 'auto' : 'smooth' })
    }
  }, [mode, preflight.state, demo])
  const recovering = demo === 'recovering'
  const driver = roles.driver
  const tool = agents.find((a) => a.name === driver)?.tool

  return (
    <section
      aria-label="Agent"
      data-glass-surface="clear"
      data-slot="panel"
      className={cn('flex min-h-0 flex-col bg-card', className)}
    >
      <h2 className="sr-only">Agent</h2>
      {demo === 'no-agents' ? (
        <div className="flex-1 p-4">
          <NoAgents />
        </div>
      ) : demo === 'agent-failed' ? (
        <div className="flex-1 p-4">
          <AgentFailed name={driver} tool={tool ?? 'Its tool'} />
        </div>
      ) : (
        <ScrollArea className="flex-1">
          <ol className="space-y-1.5 px-4 pt-5 pb-3">
            {/* Your message reads as input, the way Warp marks a prompt: a faint fill, the prompt mark in the gutter. */}
            <Entry label="You" icon={<ChevronRight className="size-4" />} className="bg-well">
              <p className="font-medium">Why does 24h + 1 min still get refunded?</p>
            </Entry>
            <Entry label={driver} icon={<ProviderIcon tool={tool} size={14} />} title={driver}>
              <Steps />
              <p className="max-w-[72ch] text-foreground-2">
                canRefund compares calendar days on the server’s UTC clock. 23:00 in Chicago is already the next day in
                UTC, so 24h + 1 min still lands on the same day. Comparing exact times fixes it.
              </p>
            </Entry>
            <TestRun />
            <Review />
            <Boundary />
            <Preflight />
            {recovering ? (
              <li className="px-3 py-2.5">
                <Recovering />
              </li>
            ) : null}
            {driving && !recovering ? (
              <Entry label="Plan" icon={<ProviderIcon tool={tool} size={14} />}>
                <AgentPlan run={run} onDecide={onDecide} />
              </Entry>
            ) : null}
          </ol>
          {/* What the driver is doing now: one quiet line, read out when it changes. */}
          <output className="block pr-6 pb-4 pl-13 text-xs text-muted-foreground">{presence.text}</output>
          <div ref={end} />
        </ScrollArea>
      )}
      <Composer
        placeholder={driving ? `Tell ${driver} what to change` : `Ask ${driver} about this module`}
        tools={tools}
      />
    </section>
  )
}
