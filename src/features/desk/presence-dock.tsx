import { BotMessageSquare, ChevronUp } from 'lucide-react'
import { useState } from 'react'

import { Led } from '@/components/instruments'
import { AvelA } from '@/components/presence'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import type { Presence } from '@/features/agent/presence'

import { AgentChip, ModeSwitch } from './desk-chips'
import type { NeedGo, NeedItem } from './needs'

/**
 * The presence, floating at the foot of the code while the agent's column is hidden: AVEL's A and what the driver is
 * doing, in one line. Open it for what waits on you (each item one click from where you answer it), who drives and
 * who you're talking to, and the way back to the agent. It takes the place of a status bar, so the desk keeps its two
 * bars, and nothing the input carried goes missing.
 */
export function PresenceDock({
  presence,
  items,
  onGo,
  onShowAgent,
}: {
  presence: Presence
  /** everything in the Needs you list; only what waits on you shows here */
  items: NeedItem[]
  onGo: (go: NeedGo) => void
  onShowAgent: () => void
}) {
  const [open, setOpen] = useState(false)
  const waiting = items.filter((n) => n.kind === 'needs' && n.go)
  const go = (g: NeedGo) => {
    setOpen(false)
    onGo(g)
  }
  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-4 z-30 flex justify-center px-4">
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            variant="ghost"
            aria-label={`Agent status: ${presence.text}${waiting.length ? `, ${waiting.length} waiting on you` : ''}`}
            className="pointer-events-auto h-9 max-w-[min(520px,100%)] gap-2.5 rounded-full bg-popover pr-3 pl-2 text-ui font-normal text-popover-foreground shadow-popover hover:bg-accent"
          >
            <AvelA state={presence.state} size={18} plate={false} />
            <span className="truncate">{presence.text}</span>
            {waiting.length ? (
              <span className="flex shrink-0 items-center gap-1.5 text-xs text-muted-foreground tabular-nums">
                <Led state="needs" className="size-1.5" />
                {waiting.length} waiting
              </span>
            ) : null}
            <ChevronUp
              aria-hidden="true"
              className={`size-3.5 shrink-0 text-muted-foreground transition-transform ${open ? '' : 'rotate-180'}`}
            />
          </Button>
        </PopoverTrigger>
        <PopoverContent side="top" sideOffset={8} className="@container w-[min(400px,calc(100vw-2rem))] p-0">
          {waiting.length ? (
            <ul aria-label="Waiting on you" className="space-y-0.5 p-1.5">
              {waiting.map((n) => (
                <li key={n.id} className="flex items-center gap-3 rounded-md px-2.5 py-2">
                  <Led state="needs" className="size-1.5" />
                  <span className="min-w-0 flex-1 truncate text-ui">{n.title}</span>
                  <Button size="sm" variant="ghost" onClick={() => go(n.go!)}>
                    Open
                  </Button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="px-4 py-3 text-ui text-muted-foreground">Nothing waits on you.</p>
          )}
          <div className="flex flex-wrap items-center gap-1 border-t border-line-row p-1.5">
            <ModeSwitch />
            <AgentChip side="top" />
            <span className="flex-1" />
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                setOpen(false)
                onShowAgent()
              }}
            >
              <BotMessageSquare /> Show agent
            </Button>
          </div>
        </PopoverContent>
      </Popover>
    </div>
  )
}
