import { Eye, GitBranch, Users } from 'lucide-react'

import { ProviderIcon } from '@/components/brand/provider-icon'
import { Led } from '@/components/instruments'
import { RowButton } from '@/components/ui/row-button'
import { DISPATCH, THREAD_TITLES, WORKTREES } from '@/demo/dispatch'
import { useDesk } from '@/features/desk/desk-context'
import { cn } from '@/lib/utils'

import { LAMP, ROLE, SAYS, seatStates } from './thread-model'

/**
 * The threads, for the workspace, the way a chat app lists them: the team's first, then each agent's thread under the
 * worktree it works in (running ones first), one line each, with a lamp, the title and its key (Alt+1…).
 */
export function AgentThreads({ driverNeeds }: { driverNeeds: boolean }) {
  const { thread, setThread, unread, drafts, roles } = useDesk()
  // a thread you left with something half-typed says so, like a chat app
  const drafted = (t: string) => t !== thread && !!drafts[t]?.trim()
  // the same answer the thread gives: the desk works out whether the driver waits on you
  const states = seatStates(roles.driver, driverNeeds)
  const running = (n: string) => states[n] === 'working' || states[n] === 'waiting'
  const seats = [...DISPATCH.team].sort((a, b) => Number(running(b.agent)) - Number(running(a.agent)))
  return (
    <div className="px-2">
      <RowButton
        aria-current={thread === 'team' ? 'page' : undefined}
        onClick={() => setThread('team')}
        className="h-7 gap-2 py-0 text-ui"
      >
        <Users aria-hidden="true" className="size-3.5 text-muted-foreground" />
        <span className="flex-1 truncate">Team thread</span>
        <span className="text-label text-muted-foreground">{drafted('team') ? 'Draft' : 'Alt+0'}</span>
      </RowButton>
      {seats.map((s) => {
        const st = states[s.agent] ?? 'idle'
        const w = WORKTREES[s.agent]
        const key = DISPATCH.team.indexOf(s) + 1
        return (
          <section key={s.agent} aria-label={w?.name ?? 'Reads only'} className="mt-2">
            <p className="flex h-6 items-center gap-1.5 px-2 text-xs text-muted-foreground">
              {w?.name ? (
                <GitBranch aria-hidden="true" className="size-3" />
              ) : (
                <Eye aria-hidden="true" className="size-3" />
              )}
              <span className={cn('truncate', w?.name && 'font-mono')}>{w?.name ?? 'Reads only'}</span>
            </p>
            <RowButton
              aria-current={thread === s.agent ? 'page' : undefined}
              aria-label={`${s.agent}, ${ROLE[s.role]}, ${SAYS[st]}${unread[s.agent] ? `, ${unread[s.agent]} new` : ''}${drafted(s.agent) ? ', draft' : ''}: ${THREAD_TITLES[s.agent] ?? ''}`}
              onClick={() => setThread(s.agent)}
              className="h-7 gap-2 py-0 text-ui"
            >
              <Led state={LAMP[st]} className={st === 'done' ? 'opacity-0' : undefined} />
              <ProviderIcon tool={s.tool} size={12} />
              <span className="flex min-w-0 flex-1 items-baseline gap-1.5">
                <span className={cn('shrink-0', unread[s.agent] ? 'font-semibold' : 'font-medium')}>{s.agent}</span>
                <span className="truncate text-muted-foreground">{THREAD_TITLES[s.agent]}</span>
              </span>
              <span
                className={cn(
                  'shrink-0 text-label',
                  st === 'waiting' ? 'text-needs-foreground' : 'text-muted-foreground',
                )}
              >
                {st === 'waiting' ? (
                  'needs you'
                ) : unread[s.agent] ? (
                  <span className="rounded-full bg-foreground/10 px-1.5 font-medium text-foreground tabular-nums">
                    {unread[s.agent]}
                  </span>
                ) : drafted(s.agent) ? (
                  'Draft'
                ) : (
                  `Alt+${key}`
                )}
              </span>
            </RowButton>
          </section>
        )
      })}
    </div>
  )
}
