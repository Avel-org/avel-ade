import {
  ArrowDown,
  ArrowLeft,
  ArrowUpRight,
  ChevronRight,
  ChevronUp,
  Copy,
  Eye,
  GitBranch,
  Package,
  Reply,
} from 'lucide-react'
import type * as React from 'react'
import { Fragment, useEffect, useRef, useState } from 'react'

import { ProviderIcon } from '@/components/brand/provider-icon'
import { FileIcon } from '@/components/file-icon'
import { Led } from '@/components/instruments'
import { Button } from '@/components/ui/button'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import type { DispatchSeat } from '@/contract/factory'
import { DISPATCH, type SeatState, type Slot, SUGGESTIONS, THREAD, type ThreadItem, WORKTREES } from '@/demo/dispatch'
import { FILES } from '@/demo/files'
import { M4 } from '@/demo/m4'
import { useDesk } from '@/features/desk/desk-context'
import { AT, WINDOW } from '@/features/editor/fix'
import { cn } from '@/lib/utils'

import type { Mode } from '@/demo/m4'

import { AgentKeypad } from './agent-keypad'
import { AgentPlan } from './agent-plan'
import { Recovering } from './agent-states'
import { Composer, PILL } from './composer'
import { Boundary, Preflight, Review, TestRun } from './entries'
import type { Presence } from './presence'
import { RailCtx, Row } from './rail'
import { foldBranches, LAMP, railsOf, ROLE, SAYS, seatOf, seatStates, soloItems, soloRails } from './thread-model'
import type { AgentRun, Choice } from './use-agent-run'

// The agent panel, as the factory sends each module a team (Dec 20). Each agent has a thread of its own, listed in the
// workspace, and the driver's opens first. The team thread has everyone: the package opens it, the driver's work is
// the main line, and a helper's work branches off the line and joins back with one line, like a commit graph.

/** An agent on the rail: its tool's mark in a small round tile. */
function Mark({ name, ring }: { name: string; ring?: 'needs' | 'live' }) {
  return (
    <span
      className={cn(
        'flex size-5 items-center justify-center rounded-full bg-card ring-1 ring-line-row',
        ring === 'needs' && 'ring-[1.5px] ring-needs',
        ring === 'live' && 'ring-[1.5px] ring-foreground/35',
      )}
    >
      <ProviderIcon tool={seatOf(name)?.tool} size={12} />
    </span>
  )
}

/** What an agent did, folded to "2 steps"; open it for one dim line per step. */
function Steps({ steps }: { steps: string[] }) {
  const [open, setOpen] = useState(false)
  return (
    <Collapsible open={open} onOpenChange={setOpen}>
      <CollapsibleTrigger className="flex items-center gap-1.5 rounded-sm text-xs text-muted-foreground outline-none hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50">
        <ChevronRight aria-hidden="true" className={cn('size-3 transition-transform', open && 'rotate-90')} />
        {steps.length} steps
      </CollapsibleTrigger>
      <CollapsibleContent>
        <ul className="mt-1.5 space-y-1 pl-4.5 font-mono text-xs text-muted-foreground">
          {steps.map((s) => (
            <li key={s}>{s}</li>
          ))}
        </ul>
      </CollapsibleContent>
    </Collapsible>
  )
}

/** The package, the thread's first entry: what the factory sent, and what each agent was given. */
function PackageCard() {
  const { notify } = useDesk()
  const [open, setOpen] = useState(false)
  // identifiers in mono, everything else in the text face
  const facts: [string, string, boolean?][] = [
    ['Owns', M4.owned, true],
    ['Locked tests', `${M4.tests.length}`],
    ['Hidden tests', `${M4.holdouts.deciding + M4.holdouts.advisory} (you see counts only)`],
    ['Budget', `$${M4.budget}`],
    ['Library', DISPATCH.libraryRelease, true],
    ['Rules', `v${DISPATCH.rulesVersion}`],
  ]
  return (
    <div className="my-2 rounded-xl bg-well p-4 shadow-raised">
      <p className="flex items-baseline gap-2 text-xs text-muted-foreground">
        <span className="font-medium text-foreground">Package from the factory</span>
        <span>{DISPATCH.receivedAt}</span>
        <Button
          variant="ghost"
          size="inline"
          className="ml-auto font-mono text-xs font-normal text-muted-foreground hover:text-foreground"
          title="Copy the package’s fingerprint"
          onClick={() => {
            void navigator.clipboard?.writeText(DISPATCH.sha256)
            notify('Copied the package’s fingerprint')
          }}
        >
          sha {DISPATCH.sha256.slice(0, 8)}
          <Copy aria-hidden="true" className="size-3" />
        </Button>
      </p>
      <p className="mt-2 text-sm font-medium text-pretty">{DISPATCH.brief}</p>
      <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-xs">
        {facts.map(([k, v, mono]) => (
          <div key={k} className="contents">
            <dt className="text-muted-foreground">{k}</dt>
            <dd className={cn('min-w-0 truncate text-foreground-2 tabular-nums', mono && 'font-mono')}>{v}</dd>
          </div>
        ))}
      </dl>
      <Collapsible open={open} onOpenChange={setOpen} className="mt-3">
        <CollapsibleTrigger className="flex items-center gap-1.5 rounded-sm text-xs text-muted-foreground outline-none hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50">
          <ChevronRight aria-hidden="true" className={cn('size-3 transition-transform', open && 'rotate-90')} />
          What each agent was given
        </CollapsibleTrigger>
        <CollapsibleContent>
          <ul className="mt-2.5 space-y-3">
            {DISPATCH.team.map((s) => (
              <li key={s.agent} className="flex gap-2.5">
                <ProviderIcon tool={s.tool} size={14} className="mt-0.5" />
                <div className="min-w-0 space-y-0.5 text-xs">
                  <p>
                    <span className="font-medium text-foreground">{s.agent}</span>{' '}
                    <span className="text-muted-foreground">
                      {ROLE[s.role]} · {s.tool} · {s.model} · {s.writes ? 'may write' : 'read only'}
                    </span>
                  </p>
                  <p className="text-pretty text-foreground-2">{s.brief}</p>
                </div>
              </li>
            ))}
          </ul>
        </CollapsibleContent>
      </Collapsible>
    </div>
  )
}

/** The team, across the top of the team thread: each agent's mark, name, part and state. A click opens its thread. */
function TeamBar({ states, onOpen }: { states: Record<string, SeatState>; onOpen: (name: string) => void }) {
  return (
    <header className="@container space-y-2 px-4 pt-3 pb-2">
      <p className="flex items-center gap-2 text-xs text-muted-foreground">
        <Package aria-hidden="true" className="size-3.5" />
        <span className="font-medium text-foreground">Dispatch 07</span>
        <span className="truncate">· {M4.module}</span>
        <span className="ml-auto shrink-0">from the factory</span>
      </p>
      <div role="group" aria-label="Team" className="flex flex-wrap gap-1.5">
        {DISPATCH.team.map((s) => {
          const st = states[s.agent] ?? 'idle'
          return (
            <Button
              key={s.agent}
              variant="ghost"
              size="sm"
              aria-label={`${s.agent}, ${ROLE[s.role]}, ${SAYS[st]}. Open ${s.agent}’s thread`}
              onClick={() => onOpen(s.agent)}
              className="rounded-full bg-well px-2.5 font-normal"
            >
              <ProviderIcon tool={s.tool} size={12} />
              <span className="font-medium text-foreground">{s.agent}</span>
              <span className="text-muted-foreground @max-[26rem]:hidden">{ROLE[s.role]}</span>
              <Led state={LAMP[st]} />
            </Button>
          )
        })}
      </div>
    </header>
  )
}

/** The top of one agent's thread: back to the team, then who it is and what it's doing (its tool, model and worktree are under the input). */
function AgentHeader({
  seat,
  state,
  role,
  onBack,
}: {
  seat: DispatchSeat
  state: SeatState
  /** its part now: the person may have swapped who drives */
  role: string
  onBack: () => void
}) {
  return (
    <header className="space-y-2 px-4 pt-3 pb-2">
      <Button variant="ghost" size="sm" className="-ml-2 font-normal text-muted-foreground" onClick={onBack}>
        <ArrowLeft />
        Team thread
      </Button>
      <div className="flex items-center gap-2.5">
        <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-well ring-1 ring-line-row">
          <ProviderIcon tool={seat.tool} size={15} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="flex items-baseline gap-2">
            <span className="text-sm font-medium">{seat.agent}</span>
            <span className="truncate text-xs text-muted-foreground">
              {role} · {seat.tool}
            </span>
          </p>
        </div>
        <span
          className={cn(
            'flex shrink-0 items-center gap-1.5 text-xs',
            state === 'waiting' ? 'text-needs-foreground' : 'text-muted-foreground',
          )}
        >
          <Led state={LAMP[state]} />
          {SAYS[state]}
        </span>
      </div>
    </header>
  )
}

/** The first entry of one agent's thread: its part of the package. */
function GivenCard({ seat }: { seat: DispatchSeat }) {
  return (
    <div className="my-2 rounded-xl bg-well p-4 shadow-raised">
      <p className="flex items-baseline gap-2 text-xs text-muted-foreground">
        <span className="font-medium text-foreground">Given to {seat.agent}</span>
        <span>{DISPATCH.receivedAt}</span>
        <span className="ml-auto">{seat.writes ? 'may write' : 'read only'}</span>
      </p>
      <p className="mt-2 text-sm text-pretty">{seat.brief}</p>
    </div>
  )
}

/** Who you're writing to: one agent, or the whole team. */
function SendTo({ to, onTo }: { to: string; onTo: (t: string) => void }) {
  return (
    <Select value={to} onValueChange={onTo}>
      <SelectTrigger aria-label="Send to" className={cn(PILL, 'bg-transparent shadow-none hover:bg-accent')}>
        <span className="text-muted-foreground">To</span>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {DISPATCH.team.map((s) => (
          <SelectItem key={s.agent} value={s.agent}>
            <span className="flex items-center gap-2">
              <ProviderIcon tool={s.tool} size={12} />
              {s.agent}
            </span>
          </SelectItem>
        ))}
        <SelectItem value="everyone">Everyone</SelectItem>
      </SelectContent>
    </Select>
  )
}

/**
 * The agent panel for a team the factory sent. The team thread: everyone on one rail, the package first. One agent's
 * thread: only what you and it said, and the handoffs it was part of.
 */
export function DispatchThread({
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
  /** under the input of the driver's thread and the team's: who drives */
  tools: React.ReactNode
  className?: string
}) {
  const { sugg, openFile, thread, setThread, roles, preflight, demo, lastNew, drafts, setDraft } = useDesk()
  const driver = roles.driver
  // who the team thread writes to: the driver, until you pick someone
  const [picked, setTo] = useState<string | null>(null)
  const to = picked ?? driver
  // A finished branch folds to its fork and join lines; open it to read what the helper said.
  const [unfolded, setUnfolded] = useState<Set<string>>(new Set())
  const end = useRef<HTMLDivElement>(null)
  // Reply puts a quote in the input; `n` makes the same quote twice still count.
  const [seed, setSeed] = useState<{ text: string; n: number }>()
  // What you sent here (the demo's agents don't answer).
  const [sent, setSent] = useState<ThreadItem[]>([])
  const seedN = useRef(0)

  const driverNeeds = presence.state === 'needs'
  const states = seatStates(driver, driverNeeds)
  const seat = seatOf(thread)
  const solo = !!seat
  // The package names the driver; on this device the person can swap who drives and who advises.
  const roleOf = (s: DispatchSeat) =>
    s.agent === driver ? 'drives' : s.agent === roles.advisor ? 'advises' : ROLE[s.role]
  // Entries from the desk's state show once there's something to show; the suggestion is Pair's, the plan Agent drives'.
  const shows: Record<Slot, boolean> = {
    'test-run': true,
    boundary: true,
    review: !!roles.advisor,
    preflight: preflight.state !== 'idle' || demo === 'preflight-error',
    recovering: demo === 'recovering',
    plan: mode === 'agent' && demo !== 'recovering',
  }
  const story = [
    ...THREAD.filter((t) => (t.kind === 'slot' ? shows[t.slot] : t.kind !== 'waiting' || mode === 'pair')),
    ...sent,
  ]
  const visible = seat ? soloItems(seat.agent, story) : foldBranches(story, unfolded)
  const rails = solo ? soloRails(visible) : railsOf(visible)
  // Opening a thread with unread entries: a "New" line above the first of them.
  const mine = visible.filter((t) => t.kind !== 'package' && t.kind !== 'you' && t.by === thread)
  const firstNew = lastNew?.thread === thread ? mine[Math.max(0, mine.length - lastNew.n)]?.id : undefined
  const openThread = (name: string) => () => setThread(name)
  // ↑ in the empty input brings back the last thing you sent in this thread
  const recall = visible.findLast((t) => t.kind === 'you' && t.sent)
  const send = (text: string) => {
    const now = new Date()
    const at = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`
    setSent((s) => [...s, { id: `sent-${s.length}`, at, kind: 'you', text, to: seat ? seat.agent : to, sent: true }])
  }

  // The thread scrolls on its own, never the page's other scrolling parts: this column's viewport only.
  const viewport = () => end.current?.closest<HTMLElement>('[data-slot="scroll-area-viewport"]') ?? null
  const glide = (view: HTMLElement, top: number) => {
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches
    view.scrollTo?.({ top, behavior: still ? 'auto' : 'smooth' })
  }
  // While the entry that waits on you is scrolled out of view, a key at the foot of the thread takes you back to it.
  const [needsAway, setNeedsAway] = useState(false)
  useEffect(() => {
    const view = viewport()
    const el = view?.querySelector('[data-needs]')
    if (!view || !el || typeof IntersectionObserver === 'undefined') return
    const io = new IntersectionObserver(([e]) => setNeedsAway(!e!.isIntersecting), { root: view, threshold: 0.4 })
    io.observe(el)
    return () => {
      io.disconnect()
      setNeedsAway(false)
    }
  }, [thread, sugg, unfolded, mode, run.choice, driverNeeds, demo])
  const toNeeds = () => {
    const view = viewport()
    const el = view?.querySelector('[data-needs]')
    if (!view || !el) return
    glide(view, el.getBoundingClientRect().top - view.getBoundingClientRect().top + view.scrollTop - 48)
  }
  // Each thread opens at its latest entry. After that it follows a new entry (yours, or one that lands) only while
  // you're near the bottom, so reading further up is never yanked away.
  const near = useRef(true)
  useEffect(() => {
    const view = viewport()
    if (!view) return
    view.scrollTop = view.scrollHeight
    near.current = true
    const track = () => {
      near.current = view.scrollHeight - view.scrollTop - view.clientHeight < 160
    }
    view.addEventListener('scroll', track, { passive: true })
    return () => view.removeEventListener('scroll', track)
  }, [thread])
  const last = visible.at(-1)
  useEffect(() => {
    const view = viewport()
    if (view && (near.current || (last?.kind === 'you' && last.sent))) glide(view, view.scrollHeight)
  }, [visible.length, last])

  const entry = (t: ThreadItem, i: number) => {
    const rail = rails[i]!
    const lane = solo || !('lane' in t) ? 0 : t.lane
    const indent = lane > 0 && 'pl-5'
    switch (t.kind) {
      case 'package':
        return seat ? (
          <Row key={t.id} rail={rail} lane={0} label={`Given to ${seat.agent}`} nodeY={30} node={<PackageNode />}>
            <GivenCard seat={seat} />
          </Row>
        ) : (
          <Row key={t.id} rail={rail} lane={0} label="Package from the factory" nodeY={30} node={<PackageNode />}>
            <PackageCard />
          </Row>
        )
      case 'you':
        return (
          <Row
            key={t.id}
            rail={rail}
            lane={0}
            label="You"
            node={
              <span className="flex size-4 items-center justify-center rounded-full bg-card ring-1 ring-foreground/25">
                <ChevronRight className="size-2.5 text-muted-foreground" />
              </span>
            }
          >
            <div className="my-1 rounded-lg bg-well px-3 py-2">
              <p className="text-xs text-muted-foreground">
                You{solo ? '' : ` to ${t.to}`} · {t.at}
              </p>
              <p className="font-medium whitespace-pre-wrap">{t.text}</p>
              {t.sent ? (
                <p className="mt-1 text-xs text-muted-foreground">
                  Sent{t.to === 'everyone' ? ' to the team' : ''}. In this demo, agents don’t answer.
                </p>
              ) : null}
            </div>
          </Row>
        )
      case 'say':
        return (
          <Row key={t.id} rail={rail} lane={lane} label={t.by} node={<Mark name={t.by} />}>
            <div className={cn('space-y-1.5 py-3', indent)}>
              <Who
                name={t.by}
                at={t.at}
                solo={solo}
                actions={
                  <EntryKeys
                    text={t.text}
                    onReply={() => setSeed({ text: `> ${t.text}\n\n`, n: seedN.current++ })}
                    onOpen={solo ? undefined : openThread(t.by)}
                    who={t.by}
                  />
                }
              />
              <Said text={t.text} />
              {t.detail ? <Steps steps={t.detail} /> : null}
            </div>
          </Row>
        )
      case 'fork':
        return (
          <Row
            key={t.id}
            rail={rail}
            lane={lane}
            label={`${t.from} asked ${t.by}`}
            nodeY={18}
            node={<Mark name={solo && t.from !== thread ? t.from : t.by} />}
          >
            <p className={cn('truncate pt-2 pb-1.5 text-xs text-muted-foreground', indent)}>
              <span className="text-foreground">{t.from}</span> → <span className="text-foreground">{t.by}</span>
              <span className="text-foreground-2"> · {t.text}</span>
            </p>
          </Row>
        )
      case 'join': {
        const open = unfolded.has(t.branch)
        return (
          <Row
            key={t.id}
            rail={rail}
            lane={lane}
            label={`${t.by} finished`}
            nodeY={16}
            node={<span className="size-2 rounded-full bg-foreground/35" />}
          >
            <p className={cn('flex items-center gap-2 pt-1.5 pb-3 text-xs text-muted-foreground', indent)}>
              <span className="truncate">
                <span className="text-foreground">{t.by}</span> finished · {t.text}
              </span>
              {solo ? null : (
                <Button
                  variant="link"
                  size="inline"
                  className="text-xs text-muted-foreground"
                  onClick={() =>
                    setUnfolded((u) => {
                      const n = new Set(u)
                      if (open) n.delete(t.branch)
                      else n.add(t.branch)
                      return n
                    })
                  }
                >
                  {open ? 'Fold' : 'Show'}
                </Button>
              )}
            </p>
          </Row>
        )
      }
      case 'live':
        return (
          <Row key={t.id} rail={rail} lane={lane} label={t.by} node={<Mark name={t.by} ring="live" />}>
            <p className={cn('flex items-center gap-2 py-3 text-xs text-muted-foreground', indent)}>
              <span className="font-medium text-foreground">{t.by}</span>
              <Led state="live" />
              <span className="truncate">{t.text}</span>
            </p>
          </Row>
        )
      case 'slot': {
        if (t.slot === 'recovering')
          return (
            <Row key={t.id} rail={rail} lane={lane} label="Recovering" node={<Mark name={t.by} ring="live" />}>
              <div className="py-3">
                <Recovering />
              </div>
            </Row>
          )
        if (t.slot === 'plan')
          return (
            <Row
              key={t.id}
              rail={rail}
              lane={lane}
              label="Plan"
              needs={driverNeeds}
              node={<Mark name={t.by} ring={driverNeeds ? 'needs' : undefined} />}
            >
              <div className="py-3">
                <AgentPlan run={run} onDecide={onDecide} />
              </div>
            </Row>
          )
        const body = { 'test-run': <TestRun />, boundary: <Boundary />, review: <Review />, preflight: <Preflight /> }[
          t.slot
        ]
        return (
          <RailCtx.Provider key={t.id} value={{ rail, lane }}>
            {body}
          </RailCtx.Provider>
        )
      }
      case 'waiting': {
        const waiting = sugg === 'open'
        return (
          <Row
            key={t.id}
            rail={rail}
            lane={lane}
            label={`${t.by}: ${waiting ? 'waiting on you' : 'answered'}`}
            needs={waiting}
            node={<Mark name={t.by} ring={waiting ? 'needs' : undefined} />}
          >
            <div className="space-y-2 py-3">
              <Who name={t.by} at={t.at} solo={solo} note={waiting ? 'waiting on you' : undefined} />
              <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg bg-well px-3 py-2.5">
                <FileIcon name={t.file} className="size-3.5" />
                <span className="font-mono text-xs">{t.file}</span>
                <span className="text-xs text-ok-foreground">{t.diff}</span>
                {waiting ? (
                  <>
                    {roles.advisor ? (
                      <span className="ml-auto truncate text-xs text-muted-foreground">
                        {roles.advisor} {M4.review.verdict.toLowerCase()}
                      </span>
                    ) : (
                      <span className="ml-auto" />
                    )}
                    <Button size="sm" variant="needs" onClick={() => openFile(WINDOW, AT)}>
                      Open the change
                    </Button>
                  </>
                ) : (
                  <span className="ml-auto text-xs text-muted-foreground">
                    {sugg === 'accepted' ? 'You accepted it' : 'You turned it down'}
                  </span>
                )}
              </div>
            </div>
          </Row>
        )
      }
    }
  }

  const status = seat
    ? seat.agent === driver
      ? presence.text
      : `${seat.agent} ${SAYS[states[seat.agent] ?? 'idle']}`
    : DISPATCH.team.map((s) => `${s.agent} ${SAYS[states[s.agent] ?? 'idle']}`).join(' · ')

  return (
    <section
      aria-label="Agent"
      data-glass-surface="clear"
      data-slot="panel"
      className={cn('flex min-h-0 flex-col bg-card', className)}
    >
      <h2 className="sr-only">{seat ? `${seat.agent}’s thread` : 'Team thread'}</h2>
      {seat ? (
        <AgentHeader
          seat={seat}
          state={states[seat.agent] ?? 'idle'}
          role={roleOf(seat)}
          onBack={() => setThread('team')}
        />
      ) : (
        <TeamBar states={states} onOpen={setThread} />
      )}
      <div className="relative flex min-h-0 flex-1 flex-col">
        <ScrollArea className="flex-1">
          <ol key={thread} className="animate-in pt-1 pb-4 pl-2 fade-in-0 motion-enter">
            {visible.map((t, i) =>
              t.id === firstNew ? (
                <Fragment key={t.id}>
                  <li aria-label="New" className="flex items-center gap-3 py-1 pr-4 pl-10">
                    <span aria-hidden="true" className="h-px flex-1 bg-foreground/20" />
                    <span className="text-label font-medium text-foreground-2">New</span>
                    <span aria-hidden="true" className="h-px w-6 bg-foreground/20" />
                  </li>
                  {entry(t, i)}
                </Fragment>
              ) : (
                entry(t, i)
              ),
            )}
          </ol>
          {/* the header says it on screen; this reads it out when it changes */}
          <output className="sr-only">{status}</output>
          <div ref={end} />
        </ScrollArea>
        {needsAway && driverNeeds ? (
          <Button
            size="sm"
            variant="needs"
            onClick={toNeeds}
            className="absolute bottom-3 left-1/2 -translate-x-1/2 animate-in rounded-full bg-popover shadow-popover fade-in-0 motion-enter"
          >
            {driver} needs you
            <ArrowDown />
          </Button>
        ) : null}
      </div>
      <Composer
        key={thread}
        suggestions={SUGGESTIONS[seat ? seat.agent : 'team']}
        seed={seed}
        draft={drafts[thread]}
        onDraft={(t) => setDraft(thread, t)}
        recall={recall?.kind === 'you' ? recall.text : undefined}
        onSend={send}
        mentions={
          seat
            ? undefined
            : DISPATCH.team.map((s) => ({
                name: s.agent,
                mark: <ProviderIcon tool={s.tool} size={12} />,
                note: roleOf(s),
              }))
        }
        onMention={setTo}
        placeholder={
          seat
            ? `Message ${seat.agent}`
            : to === 'everyone'
              ? 'Message the team, or @ an agent'
              : `Ask ${to}, or @ an agent`
        }
        lead={seat ? <Recipient seat={seat} driver={seat.agent === driver} /> : <SendTo to={to} onTo={setTo} />}
        tools={
          seat ? (
            <>
              {/* who drives is the driver's to switch; a helper's thread shows only what it runs */}
              {seat.agent === driver ? (
                <>
                  {tools}
                  <Divider />
                </>
              ) : null}
              <ModelChip seat={seat} />
            </>
          ) : (
            tools
          )
        }
        meta={seat ? <WorktreeChip seat={seat} /> : undefined}
      />
    </section>
  )
}

/**
 * Who you're writing to in one agent's thread, inside the input: its mark and name. The driver's opens the keypad
 * (who drives and who advises); a helper's only says who it is.
 */
function Recipient({ seat, driver }: { seat: DispatchSeat; driver: boolean }) {
  return driver ? (
    <AgentKeypad side="top">
      <Button
        variant="ghost"
        aria-label={`Talking to ${seat.agent}. Choose the driver and advisor`}
        title={`${seat.agent} runs in ${seat.tool}`}
        className={cn(PILL, 'text-foreground')}
      >
        <ProviderIcon tool={seat.tool} size={12} />
        {seat.agent}
        <ChevronUp aria-hidden="true" className="size-3.5 text-muted-foreground" />
      </Button>
    </AgentKeypad>
  ) : (
    <span className={cn(PILL, 'flex items-center')} title={`${seat.agent} runs in ${seat.tool}`}>
      <ProviderIcon tool={seat.tool} size={12} />
      {seat.agent}
    </span>
  )
}

/** Under one agent's input: the model it runs (a choice when it has several). Its tool is the pill's mark. */
function ModelChip({ seat }: { seat: DispatchSeat }) {
  const { agents, tuneAgent } = useDesk()
  const set = agents.find((a) => a.name === seat.agent)
  const models = set?.models ?? []
  const model = set?.model ?? seat.model
  return (
    <>
      {models.length > 1 ? (
        <Select value={model} onValueChange={(m) => tuneAgent(seat.agent, { model: m })}>
          <SelectTrigger
            size="xs"
            aria-label={`${seat.agent}’s model`}
            className="bg-transparent text-muted-foreground shadow-none hover:bg-accent"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {models.map((m) => (
              <SelectItem key={m} value={m}>
                {m}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      ) : (
        <span className="flex h-6 shrink-0 items-center px-1.5 text-xs text-muted-foreground">{model}</span>
      )}
    </>
  )
}

/** A thin rule between who drives and who you're talking to. */
function Divider() {
  return <span aria-hidden="true" className="mx-1 h-4 w-px shrink-0 bg-line-row" />
}

/** Where the agent works, quiet at the right of the input's row: its worktree, or that it only reads. */
function WorktreeChip({ seat }: { seat: DispatchSeat }) {
  const w = WORKTREES[seat.agent]
  return (
    <span
      className="flex h-6 min-w-0 items-center gap-1.5 px-1.5 text-xs text-muted-foreground @max-[26rem]:hidden"
      title={w?.note}
    >
      {w?.name ? <GitBranch aria-hidden="true" className="size-3" /> : <Eye aria-hidden="true" className="size-3" />}
      <span className={cn('truncate', w?.name && 'font-mono')}>{w?.name ?? 'reads only'}</span>
    </span>
  )
}

/** An entry's title line: who (and their part, in the team thread), when, what they wait for, and its keys. */
function Who({
  name,
  at,
  note,
  solo,
  actions,
}: {
  name: string
  at: string
  note?: string
  /** in the agent's own thread, every entry is its own: the part goes without saying */
  solo?: boolean
  actions?: React.ReactNode
}) {
  const s = seatOf(name)
  return (
    <p className="flex items-baseline gap-2">
      <span className="font-medium">{name}</span>
      <span className="truncate text-xs text-muted-foreground">
        {s && !solo ? `${ROLE[s.role]} · ` : null}
        {at}
      </span>
      {note ? <span className="ml-auto shrink-0 text-xs text-needs-foreground">{note}</span> : null}
      {actions ? <span className="ml-auto flex shrink-0 gap-0.5 self-center">{actions}</span> : null}
    </p>
  )
}

/** Copy and Reply, shown while the pointer is over an entry (or one of them has focus). */
function EntryKeys({
  text,
  onReply,
  onOpen,
  who,
}: {
  text: string
  onReply: () => void
  /** in the team thread: open the speaker's own thread */
  onOpen?: () => void
  who: string
}) {
  const { notify } = useDesk()
  const key =
    'size-6 text-muted-foreground opacity-0 group-hover/entry:opacity-100 focus-visible:opacity-100 [&_svg]:size-3.5'
  return (
    <>
      <Button
        variant="ghost"
        size="icon-xs"
        aria-label="Copy"
        title="Copy"
        className={key}
        onClick={() => {
          void navigator.clipboard?.writeText(text)
          notify('Copied')
        }}
      >
        <Copy />
      </Button>
      <Button
        variant="ghost"
        size="icon-xs"
        aria-label="Reply"
        title="Reply, quoting this"
        className={key}
        onClick={onReply}
      >
        <Reply />
      </Button>
      {onOpen ? (
        <Button
          variant="ghost"
          size="icon-xs"
          aria-label={`Open ${who}’s thread`}
          title={`Open ${who}’s thread`}
          className={key}
          onClick={onOpen}
        >
          <ArrowUpRight />
        </Button>
      ) : null}
    </>
  )
}

/**
 * An agent's words, with the files it names as links that open them, and code names (canRefund, getTime()) in the code
 * face.
 */
function Said({ text }: { text: string }) {
  const { openFile, notify } = useDesk()
  const parts = text.split(/(\b[\w/.-]+\.(?:ts|tsx|js|json)\b|\b[a-z]+[A-Z]\w*(?:\(\))?|\b\w+\(\))/g)
  return (
    <p className="max-w-[64ch] text-pretty text-foreground-2">
      {parts.map((p, i) => {
        if (i % 2 === 0) return p
        if (/\.(?:ts|tsx|js|json)$/.test(p)) {
          const file = FILES.find((f) => f.path.endsWith('/' + p) || f.path === p)
          return (
            <Button
              key={i}
              variant="link"
              size="inline"
              className="font-mono text-xs font-normal text-foreground underline decoration-foreground/25 underline-offset-4"
              title={file ? `Open ${file.path}` : 'Not in this demo'}
              onClick={() =>
                file
                  ? openFile(file.path)
                  : notify(`${p} isn’t in this demo. Only the refunds module and its tests open here.`)
              }
            >
              {p}
            </Button>
          )
        }
        return (
          <code key={i} className="font-mono text-xs text-foreground">
            {p}
          </code>
        )
      })}
    </p>
  )
}

function PackageNode() {
  return (
    <span className="flex size-5 items-center justify-center rounded-md bg-well ring-1 ring-line-row">
      <Package className="size-3 text-muted-foreground" />
    </span>
  )
}
