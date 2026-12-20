import { Link } from '@tanstack/react-router'
import { Check, Cloud, Laptop, Lock } from 'lucide-react'
import { useEffect, useState } from 'react'

import { Led } from '@/components/instruments'
import { Button } from '@/components/ui/button'
import { Choice } from '@/components/ui/choice'
import { Input } from '@/components/ui/input'
import { Field } from '@/components/ui/field'
import { MISSIONS, MODULE_BRIEF } from '@/demo/start'
import { cn } from '@/lib/utils'

import { StartCard, StartFrame } from './start-frame'

type Room = 'local' | 'cloud'

const ROOMS: { id: Room; icon: typeof Laptop; title: string; text: string }[] = [
  {
    id: 'local',
    icon: Laptop,
    title: 'This PC',
    text: 'A git worktree on the module’s branch, in a folder you choose. Fast, and works offline.',
  },
  {
    id: 'cloud',
    icon: Cloud,
    title: 'Cloud workspace',
    text: 'An isolated machine. Agents keep working with your laptop closed.',
  },
]

// What taking a module does, in order. With the engine these are module.open, the workspace setup and the first check.
const STEPS = ['Take the lease from the factory', 'Fetch the work order and its locked tests', 'Set up the workspace']

/** Taking a module: where its code lives, then the lease. Shown the first time a module is opened on this device. */
export function Setup({ missionId, moduleId }: { missionId: string; moduleId: string }) {
  const mission = MISSIONS.find((m) => m.id === missionId)
  const mod = mission?.modules.find((m) => m.id === moduleId)
  const brief = MODULE_BRIEF[moduleId]
  const [room, setRoom] = useState<Room>('local')
  const [folder, setFolder] = useState('C:\\Users\\Operator\\code\\northwind-booking')
  const [done, setDone] = useState(-1) // -1: not started; otherwise how many steps have finished

  useEffect(() => {
    if (done < 0 || done >= STEPS.length) return
    const t = setTimeout(() => setDone((d) => d + 1), 600)
    return () => clearTimeout(t)
  }, [done])

  if (!mission || !mod || !brief || mod.state !== 'open')
    return (
      <StartFrame className="grid place-items-center p-6" back="/">
        <StartCard className="w-[min(440px,100%)] space-y-3">
          <h1 className="text-lg font-semibold">This module isn’t open to take</h1>
          <p className="text-foreground-2">Someone may have taken it, or it was handed back.</p>
          <Button asChild>
            <Link to="/">Back to missions</Link>
          </Button>
        </StartCard>
      </StartFrame>
    )

  const working = done >= 0
  const finished = done >= STEPS.length
  // The demo has one desk's worth of data: M4's.
  const hasDesk = moduleId === 'M4'
  return (
    <StartFrame className="p-6" back="/">
      <div className="mx-auto w-[min(640px,100%)] space-y-5">
        <nav aria-label="Breadcrumb" className="text-ui text-muted-foreground">
          <Link to="/" className="hover:text-foreground hover:underline">
            Missions
          </Link>{' '}
          › {mission.name}
        </nav>
        <h1 className="text-xl font-semibold">
          Take {mod.id} {mod.name}
        </h1>

        <StartCard aria-label="The work order" className="grid grid-cols-[auto_1fr] gap-x-5 gap-y-2 p-5 text-ui">
          <span className="text-muted-foreground">Repository</span>
          <span className="font-mono">{brief.repo}</span>
          <span className="text-muted-foreground">Branch</span>
          <span className="font-mono">{brief.branch}</span>
          <span className="text-muted-foreground">Owned files</span>
          <span className="font-mono">{brief.owned}</span>
          {/* One list with Gate 3: nobody on the device writes these, even inside the owned files. */}
          <span className="text-muted-foreground">Protected</span>
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <Lock aria-hidden="true" className="size-3.5 text-muted-foreground" />
            {brief.protected.map((p) => (
              <span key={p} className="font-mono">
                {p}
              </span>
            ))}
          </span>
          <span className="text-muted-foreground">Tests</span>
          <span>
            {brief.locked} locked, you can read and run them · {brief.hidden} hidden, only the factory runs them
          </span>
        </StartCard>

        <fieldset disabled={working} className="space-y-3">
          <legend className="mb-3 font-semibold">Where the code lives</legend>
          <div className="grid gap-3 sm:grid-cols-2">
            {ROOMS.map((r) => (
              <Choice
                key={r.id}
                look="card"
                name="room"
                value={r.id}
                checked={room === r.id}
                onChange={() => setRoom(r.id)}
                aria-label={r.title}
                aria-describedby={`room-${r.id}`}
                labelProps={{ 'data-glass-surface': 'frost' }}
                className="flex gap-3"
              >
                <r.icon aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-foreground-2" />
                <span>
                  <span className="flex items-center gap-2 font-medium">
                    {r.title}
                    {room === r.id ? <Check aria-label="chosen" className="size-4" /> : null}
                  </span>
                  <span id={`room-${r.id}`} className="block text-ui leading-5 text-muted-foreground">
                    {r.text}
                  </span>
                </span>
              </Choice>
            ))}
          </div>
          {room === 'local' ? (
            <Field
              id="folder"
              label="Folder for the repository"
              hint={<>AVEL adds a worktree for {brief.branch} beside your clone. Your own branches aren’t touched.</>}
            >
              <Input
                id="folder"
                aria-describedby="folder-hint"
                value={folder}
                onChange={(e) => setFolder(e.target.value)}
                className="font-mono"
              />
            </Field>
          ) : (
            <p className="text-ui text-muted-foreground">
              The cloud workspace is billed to the mission, not to you. It stops when you hand back.
            </p>
          )}
        </fieldset>

        {working ? (
          <StartCard aria-label="Taking the module" className="space-y-2 p-5">
            <ol className="space-y-2" aria-live="polite">
              {STEPS.map((s, i) => (
                <li key={s} className="flex items-center gap-2.5 text-ui">
                  <Led state={i < done ? 'ok' : i === done ? 'live' : 'off'} className="size-2" />
                  <span className={cn(i > done && 'text-muted-foreground')}>{s}</span>
                  <span className="text-muted-foreground">{i < done ? 'done' : i === done ? 'working…' : ''}</span>
                </li>
              ))}
            </ol>
            {finished ? (
              <p className="pt-3 text-ui text-muted-foreground">
                {hasDesk
                  ? `Ready. ${mod.id} opens on its desk.`
                  : `Set up. In this demo only M4 has a desk, so ${mod.id} stops here: go back to missions, or open M4.`}
              </p>
            ) : null}
          </StartCard>
        ) : null}

        <div className="flex items-center justify-end gap-2">
          {finished && hasDesk ? (
            <Button variant="primary" asChild>
              <Link to="/missions/$mission/$module" params={{ mission: missionId, module: moduleId }}>
                Open the desk
              </Link>
            </Button>
          ) : finished ? (
            // Never drop someone into another module's desk without saying so: both ways out, plainly named.
            <>
              <Button variant="ghost" asChild>
                <Link to="/missions/$mission/$module" params={{ mission: 'm-booking', module: 'M4' }}>
                  Open M4 instead
                </Link>
              </Button>
              <Button variant="primary" asChild>
                <Link to="/">Back to missions</Link>
              </Button>
            </>
          ) : (
            <>
              <Button variant="ghost" asChild>
                <Link to="/">Cancel</Link>
              </Button>
              <Button variant="primary" onClick={() => setDone(0)} disabled={working || (room === 'local' && !folder)}>
                Take the module
              </Button>
            </>
          )}
        </div>
      </div>
    </StartFrame>
  )
}
