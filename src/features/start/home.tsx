import { Link, useNavigate } from '@tanstack/react-router'
import { ChevronRight, LogOut } from 'lucide-react'
import { useEffect, useState } from 'react'

import { PersonAvatar } from '@/components/brand/avatar'
import { Lcd } from '@/components/instruments'
import { Skeleton } from '@/components/ui/skeleton'
import { practiceDone } from '@/lib/practice'
import { AvelA } from '@/components/presence'
import { Button } from '@/components/ui/button'
import { Alert, EmptyState } from '@/components/ui/notice'
import { Table, TableHead, TableHeaderRow } from '@/components/ui/table'
import { MISSIONS, type ModuleCard } from '@/demo/start'
import { cn } from '@/lib/utils'

import { setSignedIn } from './device'
import { ModuleRow } from './module-row'
import { StartCard, StartFrame } from './start-frame'

const greeting = (h: number) =>
  h < 5
    ? 'Working late'
    : h < 12
      ? 'Good morning'
      : h < 17
        ? 'Good afternoon'
        : h < 22
          ? 'Good evening'
          : 'Working late'

/** A labelled readout key: a silkscreen label and an LCD. */
function Readout({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-2 rounded-lg bg-key py-1.5 pr-1.5 pl-3 shadow-key">
      <dt className="tracking-label font-mono text-label text-muted-foreground">{label}</dt>
      <dd>
        <Lcd>{children}</Lcd>
      </dd>
    </div>
  )
}

/** The mission's progress: one segment per module, lit by its state, with the count in words. */
function MissionProgress({ modules }: { modules: ModuleCard[] }) {
  const back = modules.filter((m) => m.state === 'handed-back').length
  return (
    <span className="flex items-center gap-3">
      <span aria-hidden="true" className="flex gap-1">
        {modules.map((m) => (
          <span
            key={m.id}
            className={cn(
              'h-1.5 w-6 rounded-full shadow-inset',
              m.state === 'handed-back' ? 'bg-ok' : m.state === 'yours' ? 'bg-primary' : 'bg-lamp-off',
            )}
          />
        ))}
      </span>
      <span className="text-xs text-muted-foreground">
        {back} of {modules.length} handed back
      </span>
    </span>
  )
}

/** Home: what's waiting on you first, then every mission and module this person can see, with what they can do. */
export const HOME_STATES = ['ready', 'empty', 'loading', 'error'] as const
export type HomeState = (typeof HOME_STATES)[number]

/** Missions while module.list is on its way: the same shape as the real list, so nothing jumps when it lands. */
function MissionsLoading() {
  return (
    <StartCard aria-busy="true" aria-label="Loading your missions" className="space-y-4 p-5">
      <Skeleton className="h-5 w-48" />
      {[0, 1, 2, 3, 4].map((i) => (
        <div key={i} className="flex items-center gap-4 border-t border-line-row pt-4">
          <Skeleton className="h-6 w-9" />
          <Skeleton className="h-4 flex-1" />
          <Skeleton className="h-2 w-16" />
          <Skeleton className="h-6 w-16" />
        </div>
      ))}
    </StartCard>
  )
}

/** module.list failed. Said plainly, with what's safe and the one thing to do. */
function MissionsError() {
  return (
    <StartCard className="py-4">
      <Alert
        as="h2"
        visual={<AvelA state="paused" size={72} />}
        title="Couldn’t load your missions"
        actions={
          <Button asChild>
            <Link to="/">Try again</Link>
          </Button>
        }
      >
        <p>
          The factory didn’t answer (timed out after 10 s). Your modules and their work are safe; only this list
          couldn’t load.
        </p>
      </Alert>
    </StartCard>
  )
}

/** No work yet: what a mission is, and a practice mission to learn the loop on this device. */
function NoWork() {
  const done = practiceDone()
  return (
    <StartCard className="py-4">
      <EmptyState
        as="h2"
        visual={<AvelA state={done ? 'done' : 'idle'} size={88} />}
        title="No work yet"
        actions={
          <Button variant={done ? 'default' : 'primary'} asChild>
            <Link to="/missions/$mission/$module" params={{ mission: 'practice', module: 'M4' }}>
              {done ? 'Practice again' : 'Try the practice mission'}
            </Link>
          </Button>
        }
      >
        <p>
          A mission is a client’s project, split into modules. When the factory gives you a module, it shows up here,
          with its tests and the files it may change.
        </p>
        <p className="text-muted-foreground">
          {done
            ? 'You’ve done the practice mission. Run it again any time.'
            : 'Meanwhile, try a practice mission on this device: pair with your agent, run pre-flight and hand back, in about three minutes.'}
        </p>
      </EmptyState>
    </StartCard>
  )
}

export function Home({ state = 'ready' }: { state?: HomeState }) {
  const empty = state !== 'ready'
  const navigate = useNavigate()
  const [hour] = useState(() => new Date().getHours())
  const missions = empty ? [] : MISSIONS
  const waiting = missions.flatMap((mi) => mi.modules.filter((m) => m.needsYou).map((m) => ({ mi, m })))
  const modules = missions.flatMap((mi) => mi.modules)
  // The window's title says when something waits on you, so it shows in the taskbar too.
  useEffect(() => {
    document.title = waiting.length ? `● ${waiting.length} waiting · Missions — AVEL` : 'Missions — AVEL'
  }, [waiting.length])
  const signOut = () => {
    setSignedIn(false)
    void navigate({ to: '/sign-in' })
  }
  return (
    <StartFrame
      className="p-6"
      actions={
        <>
          <span className="flex items-center gap-2 text-ui text-foreground-2">
            <PersonAvatar initials="OP" className="size-7 text-label" /> Operator
          </span>
          <Button variant="ghost" size="sm" onClick={signOut}>
            <LogOut aria-hidden="true" /> Sign out
          </Button>
        </>
      }
    >
      <div className="mx-auto w-[min(1040px,100%)] space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-sm text-muted-foreground">{greeting(hour)}, Operator</p>
            <h1 className="text-2xl font-semibold tracking-tight">Missions</h1>
          </div>
          {missions.length ? (
            <dl aria-label="At a glance" className="flex flex-wrap gap-2">
              <Readout label="WAITING">{waiting.length}</Readout>
              <Readout label="YOURS">{modules.filter((m) => m.state === 'yours').length}</Readout>
              <Readout label="HANDED BACK">
                {modules.filter((m) => m.state === 'handed-back').length}/{modules.length}
              </Readout>
            </dl>
          ) : null}
        </div>

        {waiting.length ? (
          <StartCard
            aria-labelledby="waiting-h"
            className="flex items-center gap-4 p-4 ring-[1.5px] ring-needs outline-4 outline-needs/12"
          >
            <span className="min-w-0 flex-1">
              <h2 id="waiting-h" className="text-xs font-medium text-needs-foreground">
                Waiting on you
              </h2>
              <ul className="mt-1 space-y-1">
                {waiting.map(({ m }) => (
                  <li key={m.id}>
                    {m.needsYou}{' '}
                    <span className="text-muted-foreground">
                      in {m.id} {m.name}
                    </span>
                  </li>
                ))}
              </ul>
            </span>
            {waiting.map(({ mi, m }) => (
              <Button key={m.id} size="sm" variant="needs" asChild>
                <Link to="/missions/$mission/$module" params={{ mission: mi.id, module: m.id }}>
                  Look at it <ChevronRight aria-hidden="true" />
                </Link>
              </Button>
            ))}
          </StartCard>
        ) : null}

        {state === 'loading' ? (
          <MissionsLoading />
        ) : state === 'error' ? (
          <MissionsError />
        ) : missions.length ? (
          missions.map((mi) => (
            <StartCard key={mi.id} aria-labelledby={`${mi.id}-h`} className="overflow-hidden p-0">
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 px-5 pt-4 pb-3">
                <h2 id={`${mi.id}-h`} className="text-base font-semibold">
                  {mi.name}
                </h2>
                <span className="text-ui text-muted-foreground">{mi.client}</span>
                <span className="ml-auto">
                  <MissionProgress modules={mi.modules} />
                </span>
              </div>
              <Table>
                <thead>
                  <TableHeaderRow>
                    <TableHead className="pl-5">Module</TableHead>
                    <TableHead>Locked tests</TableHead>
                    <TableHead className="max-lg:hidden">On it</TableHead>
                    <TableHead className="max-lg:hidden">Updated</TableHead>
                    <TableHead>State</TableHead>
                    <TableHead className="pr-5">
                      <span className="sr-only">Action</span>
                    </TableHead>
                  </TableHeaderRow>
                </thead>
                <tbody>
                  {mi.modules.map((m) => (
                    <ModuleRow key={m.id} mission={mi} m={m} />
                  ))}
                </tbody>
              </Table>
            </StartCard>
          ))
        ) : (
          <NoWork />
        )}
      </div>
    </StartFrame>
  )
}
