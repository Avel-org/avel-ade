import { Link } from '@tanstack/react-router'
import { CloudOff, Download, FileWarning, GraduationCap, UserX } from 'lucide-react'
import type * as React from 'react'

import { useState } from 'react'

import { Button } from '@/components/ui/button'
import type { DeskState } from '@/demo/states'
import { cn } from '@/lib/utils'

import { AskForLease } from '@/features/lease/ask-for-lease'

import { useDesk } from './desk-context'

interface Banner {
  icon: React.ComponentType<{ className?: string; 'aria-hidden'?: boolean }>
  /** 'bad' for what stops the work until someone acts; 'info' for what the person can work through */
  tone: 'bad' | 'info'
  title: string
  text: string
  /** `ask` opens the request to the lease holder instead of running something */
  action?: { label: string; primary?: boolean; ask?: boolean; run: (desk: ReturnType<typeof useDesk>) => void }
}

// The desk-wide states. Each one is a fact from the log or the factory, said once, with the one thing to do about it.
const BANNERS: Partial<Record<DeskState, Banner>> = {
  'lease-lost': {
    icon: UserX,
    tone: 'bad',
    title: 'You’re no longer driving M4.',
    text: 'Dana took the lease on another device at 10:41. Your commits are on the module branch; edits you hadn’t committed stay on this device. The agents are paused.',
    action: { label: 'Ask for it back…', run: () => undefined, ask: true },
  },
  offline: {
    icon: CloudOff,
    tone: 'info',
    title: 'Can’t reach the factory since 10:20.',
    text: 'Keep working: edits, agents and pre-flight still run here. Hand back and the hidden tests wait until it’s back.',
    action: { label: 'Try again', run: (d) => d.notify('Still can’t reach it. Trying again every 30 s.') },
  },
  update: {
    icon: Download,
    tone: 'bad',
    title: 'This ADE needs an update.',
    text: 'The factory now speaks contract 2.0 and this ADE speaks 1.4. Your work is safe on this device.',
    action: { label: 'Update and restart', primary: true, run: (d) => d.notify('Downloading the update…') },
  },
  chain: {
    icon: FileWarning,
    tone: 'bad',
    title: 'The log’s record is broken at event 1,207.',
    text: 'It doesn’t follow from event 1,206, so the log may have been changed. Nothing can be handed back until it’s looked at.',
    action: { label: 'Open the log', run: (d) => d.showOutput('log') },
  },
}

/** A strip under the top bar for a state that affects the whole desk. It can't be dismissed: it goes when the state does. */
export function DeskBanner() {
  const desk = useDesk()
  const [asking, setAsking] = useState(false)
  const [asked, setAsked] = useState(false)
  const b = desk.demo ? BANNERS[desk.demo] : undefined
  if (!b && desk.practice)
    return (
      <output
        data-glass-surface="clear"
        className="flex shrink-0 animate-in items-center gap-3 border-t border-line-row bg-accent px-4 py-2 text-ui fade-in-0 motion-enter slide-in-from-top-1"
      >
        <GraduationCap aria-hidden className="size-4 shrink-0 text-foreground-2" />
        <p className="min-w-0 flex-1">
          <span className="font-semibold">Practice mission, on this device only.</span>{' '}
          <span className="text-foreground-2">
            Take Iyo’s suggestion, run pre-flight, then hand back. Nothing goes to a factory, so it ends without a
            receipt.
          </span>
        </p>
        <Button size="sm" asChild>
          <Link to="/">Leave practice</Link>
        </Button>
      </output>
    )
  if (!b) return null
  return (
    <div
      role={b.tone === 'bad' ? 'alert' : 'status'}
      data-glass-surface="clear"
      className={cn(
        'flex shrink-0 animate-in items-center gap-3 border-t border-line-row px-4 py-2 text-ui fade-in-0 motion-enter slide-in-from-top-1',
        b.tone === 'bad' ? 'bg-destructive/12' : 'bg-accent',
      )}
    >
      <b.icon
        aria-hidden
        className={cn('size-4 shrink-0', b.tone === 'bad' ? 'text-destructive-foreground' : 'text-foreground-2')}
      />
      <p className="min-w-0 flex-1">
        <span className="font-semibold">{b.title}</span> <span className="text-foreground-2">{b.text}</span>
      </p>
      {b.action?.ask ? (
        <>
          <Button size="sm" disabled={asked} onClick={() => setAsking(true)}>
            {asked ? 'Asked Dana' : b.action.label}
          </Button>
          <AskForLease
            open={asking}
            onOpenChange={setAsking}
            holder="Dana"
            module="M4"
            onSent={() => {
              setAsked(true)
              desk.notify('Asked Dana for M4. You’ll see her answer here.')
            }}
          />
        </>
      ) : b.action ? (
        <Button size="sm" variant={b.action.primary ? 'primary' : 'default'} onClick={() => b.action?.run(desk)}>
          {b.action.label}
        </Button>
      ) : null}
    </div>
  )
}
