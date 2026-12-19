import { Link } from '@tanstack/react-router'
import { useEffect, useState } from 'react'

import { AgentAvatar, PersonAvatar } from '@/components/brand/avatar'
import { Lcd, Led } from '@/components/instruments'
import { Button } from '@/components/ui/button'
import { Keycap } from '@/components/ui/kbd'
import { Meter } from '@/components/ui/meter'
import { toolOf } from '@/demo/m4'
import type { Mission, ModuleCard, ModuleState } from '@/demo/start'
import { AskForLease } from '@/features/lease/ask-for-lease'
import { cn } from '@/lib/utils'

// One module's row on Missions: its id as a keycap, name and note (with your lease counting down), locked tests, who's
// on it, when it changed, its state, and the one thing you can do with it.

const stateLabel: Record<ModuleState, { text: string; lamp: 'live' | 'off' | 'ok' }> = {
  yours: { text: 'Yours', lamp: 'live' },
  open: { text: 'Open', lamp: 'off' },
  taken: { text: 'Taken', lamp: 'off' },
  'handed-back': { text: 'Handed back', lamp: 'ok' },
}

const FULL: Intl.DateTimeFormatOptions = {
  weekday: 'long',
  month: 'short',
  day: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
}

/** Your lease, counting down on an LCD each second (with the engine: from the lease's expiry). */
function LeaseLeft({ seconds }: { seconds: number }) {
  const [left, setLeft] = useState(seconds)
  useEffect(() => {
    const t = setInterval(() => setLeft((s) => Math.max(0, s - 1)), 1000)
    return () => clearInterval(t)
  }, [])
  const mm = String(Math.floor(left / 60)).padStart(2, '0')
  const ss = String(left % 60).padStart(2, '0')
  return (
    <>
      {' · lease '}
      <Lcd size="sm">
        <time dateTime={`PT${Math.floor(left / 60)}M${left % 60}S`}>
          {mm}:{ss}
        </time>
      </Lcd>
      {' left'}
    </>
  )
}

/** Locked tests passing, as a thin bar and a count. */
function TestBar({ pass, total }: { pass: number; total: number }) {
  return (
    <span className="flex items-center gap-2" title={`${pass} of ${total} locked tests pass`}>
      <Meter
        aria-hidden="true"
        value={pass}
        max={total}
        className="w-16"
        barClassName={pass === total ? 'bg-ok' : 'bg-primary'}
      />
      <span className="font-mono text-xs text-foreground-2 tabular-nums">
        {pass}/{total}
      </span>
      <span className="sr-only">locked tests pass</span>
    </span>
  )
}

function People({ people }: { people: ModuleCard['people'] }) {
  if (!people.length) return <span className="text-xs text-muted-foreground">No one yet</span>
  return (
    // A stack: each face overlaps the last, ringed in the page's colour; an agent carries its tool's mark.
    <span className="flex items-center -space-x-1" title={people.map((p) => p.name).join(', ')}>
      {people.map((p) =>
        p.agent ? (
          <span key={p.name} className="rounded-full ring-2 ring-card">
            <AgentAvatar name={p.agent} size={24} tool={toolOf(p.agent)} />
          </span>
        ) : (
          <PersonAvatar key={p.name} initials={p.initials ?? '?'} className="size-6 text-label ring-2 ring-card" />
        ),
      )}
      <span className="sr-only">{people.map((p) => p.name).join(', ')}</span>
    </span>
  )
}

export function ModuleRow({ mission, m }: { mission: Mission; m: ModuleCard }) {
  const s = stateLabel[m.state]
  const [asking, setAsking] = useState(false)
  const [asked, setAsked] = useState(false)
  const holder = m.people[0]?.name ?? 'the holder'
  const open = m.state === 'yours' || m.state === 'open'
  return (
    <tr className={cn('group border-t border-line-row', open ? 'hover:bg-accent/60' : 'text-foreground-2')}>
      <th
        scope="row"
        aria-labelledby={`${m.id}-name`}
        className={cn(
          'py-3 pr-4 pl-5 text-left font-normal transition-shadow',
          open &&
            'group-focus-within:shadow-[inset_2px_0_0_var(--foreground)] group-hover:shadow-[inset_2px_0_0_var(--foreground)]',
        )}
      >
        <span className="flex items-center gap-3">
          {/* The module's id as a keycap */}
          <Keycap aria-hidden="true" className="w-9">
            {m.id}
          </Keycap>
          <span className="min-w-0">
            <span id={`${m.id}-name`} className={cn('block font-medium', open && 'text-foreground')}>
              <span className="sr-only">{m.id} </span>
              {m.name}
            </span>
            <span className="block truncate text-xs text-muted-foreground">
              {asked ? `Asked ${holder} · waiting for an answer` : m.note}
              {m.leaseSeconds ? <LeaseLeft seconds={m.leaseSeconds} /> : null}
            </span>
          </span>
        </span>
      </th>
      <td className="py-3 pr-4">
        <TestBar {...m.tests} />
      </td>
      <td className="py-3 pr-4 max-lg:hidden">
        <People people={m.people} />
      </td>
      <td className="py-3 pr-4 text-xs text-muted-foreground tabular-nums max-lg:hidden">
        <time dateTime={m.updatedAt} title={new Date(m.updatedAt).toLocaleString('en-US', FULL)}>
          {m.updated}
        </time>
      </td>
      <td className="py-3 pr-4">
        <span className="tracking-label flex items-center gap-1.5 font-mono text-label whitespace-nowrap uppercase">
          <Led state={s.lamp} className="size-2" />
          {s.text}
        </span>
      </td>
      <td className="py-3 pr-5 text-right">
        {m.state === 'yours' ? (
          <Button size="sm" variant="primary" asChild>
            <Link to="/missions/$mission/$module" params={{ mission: mission.id, module: m.id }}>
              Open
            </Link>
          </Button>
        ) : m.state === 'open' ? (
          <Button size="sm" asChild>
            <Link to="/setup/$mission/$module" params={{ mission: mission.id, module: m.id }}>
              Take it…
            </Link>
          </Button>
        ) : m.state === 'taken' ? (
          <>
            <Button size="sm" variant="ghost" disabled={asked} onClick={() => setAsking(true)}>
              {asked ? 'Asked' : `Ask ${holder}…`}
            </Button>
            <AskForLease
              open={asking}
              onOpenChange={setAsking}
              holder={holder}
              module={m.id}
              onSent={() => setAsked(true)}
            />
          </>
        ) : (
          <Button size="sm" variant="ghost" asChild>
            <Link to="/receipt/$mission/$module" params={{ mission: mission.id, module: m.id }}>
              Receipt
            </Link>
          </Button>
        )}
      </td>
    </tr>
  )
}
