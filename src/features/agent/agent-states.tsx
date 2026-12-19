import { RotateCcw } from 'lucide-react'

import { Led } from '@/components/instruments'
import { AvelA } from '@/components/presence'
import { Button } from '@/components/ui/button'
import { Alert, EmptyState } from '@/components/ui/notice'
import { useDesk } from '@/features/desk/desk-context'

/** The driver stopped unexpectedly; AVEL is bringing it back from the log (CR-64 rule 6). Nothing runs twice. */
export function Recovering() {
  return (
    <section
      aria-labelledby="recover-h"
      aria-live="polite"
      className="space-y-2 rounded-lg bg-accent p-3 text-ui leading-5"
    >
      <h3 id="recover-h" className="flex items-center gap-2 font-semibold">
        <RotateCcw
          aria-hidden="true"
          className="size-4 animate-spin [animation-direction:reverse] [animation-duration:2s]"
        />
        Iyo stopped unexpectedly
      </h3>
      <p className="text-foreground-2">
        It quit (exit 137) during <span className="font-mono">pnpm test refunds</span>. AVEL is restarting it and
        reloading its session from the log.
      </p>
      <ul className="space-y-1 text-xs">
        <li className="flex items-center gap-2">
          <Led state="ok" className="size-2" /> Restarted Claude Code
        </li>
        <li className="flex items-center gap-2">
          <Led state="live" className="size-2" /> Reloading its session · event 1,206
        </li>
        <li className="flex items-center gap-2 text-muted-foreground">
          <Led state="off" className="size-2" /> Send again the 2 commands it hadn’t finished
        </li>
      </ul>
    </section>
  )
}

/**
 * The driver couldn't start (agents.start failed): said plainly, in the pane, with what to do. Not a box over the work:
 * the code stays usable, and Solo still works.
 */
export function AgentFailed({ name, tool }: { name: string; tool: string }) {
  const { setDemo, showOutput, setMode } = useDesk()
  return (
    <Alert
      visual={<AvelA state="paused" size={72} />}
      title={`${name} couldn’t start`}
      actions={
        <>
          <Button variant="primary" onClick={() => setDemo(undefined)}>
            Try again
          </Button>
          <Button onClick={() => showOutput('terminal')}>Open the terminal</Button>
          <Button variant="ghost" onClick={() => setMode('solo')}>
            Work Solo
          </Button>
        </>
      }
    >
      <p>
        {tool} stopped before it was ready (exit 1): it isn’t signed in. Sign in with its own tool, then try again. AVEL
        never signs in for it.
      </p>
    </Alert>
  )
}

/** No coding agent is set up yet: the desk still works Solo. */
export function NoAgents() {
  const { openSheet, setMode } = useDesk()
  return (
    <EmptyState
      visual={<AvelA state="paused" size={72} />}
      title="No coding agent yet"
      actions={
        <>
          <Button variant="primary" onClick={() => openSheet('settings', 'agents')}>
            Add a coding agent…
          </Button>
          <Button variant="ghost" onClick={() => setMode('solo')}>
            Work Solo
          </Button>
        </>
      }
    >
      <p>Add one to pair with you or to drive. It uses its own account; AVEL starts it and reads what it does.</p>
    </EmptyState>
  )
}
