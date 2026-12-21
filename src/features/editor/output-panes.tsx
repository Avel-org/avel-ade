import { Check, Lock, MailCheck, X } from 'lucide-react'
import { useState } from 'react'

import { Button } from '@/components/ui/button'
import { Alert } from '@/components/ui/notice'
import { RowButton } from '@/components/ui/row-button'
import { Table } from '@/components/ui/table'
import { M4 } from '@/demo/m4'
import { describeEvent } from '@/engine/live'
import type { CheckState } from '@/features/handback/preflight'
import { cn } from '@/lib/utils'

import { useDesk } from '@/features/desk/desk-context'

const tone = { cmd: 'text-term-foreground', ok: 'text-term-ok', bad: 'text-term-bad', dim: 'text-term-dim' }

type Line = { text: string; tone: keyof typeof tone; link?: string }

/** What the demo terminal answers. The desktop app runs a real shell (terminal.run) in the module's workspace. */
function answer(cmd: string, fixed: boolean): Line[] {
  if (cmd === 'git status')
    return [
      { text: 'On branch m4-refunds', tone: 'dim' },
      { text: '  modified:   src/api/refunds/window.ts', tone: fixed ? 'ok' : 'dim' },
    ]
  if (cmd.startsWith('pnpm test'))
    return [
      ...M4.tests.map(
        (t) => ({ text: (fixed || t.pass ? '✓ ' : '✗ ') + t.name, tone: fixed || t.pass ? 'ok' : 'bad' }) as Line,
      ),
      { text: fixed ? '3 passed' : '2 passed, 1 failed', tone: 'dim' },
    ]
  if (cmd === 'clear') return []
  return [{ text: `${cmd.split(' ')[0]}: the demo terminal knows git status, pnpm test and clear`, tone: 'dim' }]
}

export function TerminalPane() {
  const { fixed, openFile } = useDesk()
  const [typed, setTyped] = useState<Line[] | null>(null) // null until you run something: then the run so far
  const [cmd, setCmd] = useState('')
  const watch: Line[] = fixed
    ? [
        { text: '$ pnpm test refunds --watch', tone: 'cmd' },
        ...M4.tests.map((t) => ({ text: '✓ ' + t.name, tone: 'ok' as const })),
        { text: '3 passed · watching for changes', tone: 'dim' },
      ]
    : (M4.terminal as Line[])
  const lines = typed ?? watch
  const run = (e: React.FormEvent) => {
    e.preventDefault()
    const c = cmd.trim()
    if (!c) return
    setTyped(c === 'clear' ? [] : [...lines, { text: '$ ' + c, tone: 'cmd' }, ...answer(c, fixed)])
    setCmd('')
  }
  return (
    <div className="flex min-h-full flex-col px-4 py-3 font-mono text-ui leading-[1.7]">
      {/* long lines wrap, so nothing runs under the fault rail at the edge */}
      <pre className="font-mono break-words whitespace-pre-wrap">
        {lines.map((l, i) => (
          <div key={i + l.text} className={cn('relative pr-6', tone[l.tone])}>
            {l.text}
            {l.link ? (
              <Button
                variant="link"
                size="inline"
                onClick={() => openFile('tests/refunds/window.spec.ts', 12)}
                className="font-normal text-inherit underline decoration-dotted hover:decoration-solid"
              >
                {l.link}
              </Button>
            ) : null}
            {/* The fault rail: a mark at the edge for each failing line, to find them in a long run. */}
            {l.tone === 'bad' ? (
              <span
                aria-hidden="true"
                className="absolute top-[calc(50%-2px)] right-0 h-1 w-2.5 rounded-full bg-term-bad"
              />
            ) : null}
          </div>
        ))}
      </pre>
      <form onSubmit={run} className="mt-auto flex items-center gap-2 pt-1 text-term-foreground">
        <span aria-hidden="true">$</span>
        <label htmlFor="term-cmd" className="sr-only">
          Run a command in the module’s workspace
        </label>
        <input
          id="term-cmd"
          value={cmd}
          onChange={(e) => setCmd(e.target.value)}
          autoComplete="off"
          spellCheck={false}
          placeholder="Run a command, like git status"
          className="min-w-0 flex-1 bg-transparent caret-term-foreground outline-none placeholder:text-term-dim"
        />
      </form>
    </div>
  )
}

type Light = 'off' | 'fault' | 'needs'

/** The annunciator: one light per kind of trouble, lit when there is some. A lit light takes you to it. */
function Annunciator() {
  const { fixed, boundary, openFile, preflight } = useDesk()
  const cells: { label: string; state: Light; title: string; go?: () => void }[] = [
    { label: 'TYPE', state: 'off', title: 'Typecheck: no problems' },
    { label: 'LINT', state: 'off', title: 'Lint: no problems' },
    fixed
      ? { label: 'TEST', state: 'off', title: 'Locked tests pass here' }
      : {
          label: 'TEST',
          state: 'fault',
          title: '1 locked test fails',
          go: () => openFile('tests/refunds/window.spec.ts', 12),
        },
    boundary === 'open'
      ? { label: 'BOUNDARY', state: 'needs', title: 'Iyo tried a file outside the module: decide in the agent pane' }
      : { label: 'BOUNDARY', state: 'off', title: 'No boundary questions' },
    { label: 'BUDGET', state: 'off', title: `$${M4.spend.pair.toFixed(2)} of $${M4.budget} spent` },
    preflight.stale
      ? { label: 'PRE-FLIGHT', state: 'fault', title: 'The code changed since the last pre-flight: run it again' }
      : { label: 'PRE-FLIGHT', state: 'off', title: 'Pre-flight is up to date or not run yet' },
  ]
  return (
    <fieldset className="grid grid-cols-6 gap-1">
      <legend className="sr-only">Warning lights</legend>
      {cells.map((c) => (
        <button
          key={c.label}
          type="button"
          disabled={!c.go}
          onClick={c.go}
          title={c.title}
          aria-label={`${c.label}: ${c.title}`}
          className={cn(
            'tracking-label rounded-sm py-1 text-center font-mono text-label shadow-lcd outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:cursor-default',
            c.state === 'off' && 'bg-lcd text-lcd-foreground/50',
            c.state === 'fault' && 'bg-destructive text-white',
            c.state === 'needs' && 'bg-needs text-black',
          )}
        >
          {c.label}
        </button>
      ))}
    </fieldset>
  )
}

export function ProblemsPane() {
  const { fixed, openFile } = useDesk()
  return (
    <div className="space-y-3 px-4 py-3">
      <Annunciator />
      {fixed ? (
        <p className="text-muted-foreground">No problems.</p>
      ) : (
        <ul>
          <li>
            <RowButton onClick={() => openFile('tests/refunds/window.spec.ts', 12)} className="items-start">
              <X aria-label="fails" className="mt-0.5 size-4 shrink-0 text-destructive-foreground" />
              <span className="min-w-0 flex-1">
                <span className="block">A refund 24h + 1 min after booking is still refunded</span>
                <span className="block font-mono text-xs text-muted-foreground">
                  tests/refunds/window.spec.ts:12 · expected refused, received refunded
                </span>
              </span>
            </RowButton>
          </li>
        </ul>
      )}
    </div>
  )
}

export function TestsPane() {
  const { fixed } = useDesk()
  return (
    <div className="space-y-3 px-4 py-3">
      <p className="flex items-center gap-2 text-xs text-muted-foreground">
        <Lock aria-hidden="true" className="size-3.5" /> Locked: these tests can’t be changed here, by you or the agent.
      </p>
      <ul className="space-y-2">
        {M4.tests.map((t) => {
          const pass = t.pass || fixed
          return (
            <li key={t.name} className="flex gap-2 leading-5">
              {pass ? (
                <Check aria-label="passes" className="mt-0.5 size-4 shrink-0 text-ok-foreground" />
              ) : (
                <X aria-label="fails" className="mt-0.5 size-4 shrink-0 text-destructive-foreground" />
              )}
              <span className={cn(!pass && 'font-medium')}>{t.name}</span>
            </li>
          )
        })}
      </ul>
      <p className="flex items-center gap-2 text-xs text-muted-foreground">
        <MailCheck aria-hidden="true" className="size-4" /> {M4.holdouts.deciding} hidden tests decide at Gate 5. You
        see the count, never the tests; only the factory runs them.
      </p>
    </div>
  )
}

const mark: Record<CheckState, React.ReactNode> = {
  pass: <Check aria-label="passes" className="size-4 text-ok-foreground" />,
  fail: <X aria-label="fails" className="size-4 text-destructive-foreground" />,
  hidden: <Lock aria-label="hidden" className="size-4 text-muted-foreground" />,
}

export function PreflightPane() {
  const { preflight, runPreflight, openSheet, advisory, askAdvisory, demo, setDemo, setOutputTab } = useDesk()
  const result =
    preflight.state === 'idle'
      ? 'Not run yet.'
      : preflight.state === 'running'
        ? 'Running…'
        : preflight.stale
          ? 'The code changed since this run. Run it again before handing back.'
          : preflight.passed
            ? 'Pre-flight passed (not verified). Ready to hand back; only the factory’s receipt makes it verified.'
            : 'Pre-flight failed (not verified). Fix what failed, then run it again.'
  // Couldn't run is not a fail: nothing was checked, so it says so and offers to run again.
  if (demo === 'preflight-error')
    return (
      <Alert
        layout="inline"
        title="Pre-flight couldn’t run"
        actions={
          <>
            <Button
              size="sm"
              variant="primary"
              onClick={() => {
                setDemo(undefined)
                setTimeout(runPreflight) // after the state clears
              }}
            >
              Run again
            </Button>
            <Button size="sm" onClick={() => setOutputTab('terminal')}>
              Open the terminal
            </Button>
          </>
        }
      >
        <p>
          The test runner stopped before it reported (exit 127: vitest not found). Nothing was checked, so this isn’t a
          fail. Run <span className="font-mono">npm ci</span> in the terminal, then run it again.
        </p>
      </Alert>
    )
  return (
    <div className="space-y-3 px-4 py-3">
      <div className="flex items-center gap-3">
        <output className="flex-1">{result}</output>
        {preflight.state === 'done' && preflight.passed ? (
          <Button size="sm" variant="primary" onClick={() => openSheet('handback')}>
            Hand back…
          </Button>
        ) : null}
        <Button size="sm" onClick={runPreflight} loading={preflight.state === 'running'}>
          {preflight.state === 'idle' ? 'Run pre-flight' : 'Run again'}
        </Button>
      </div>
      <ul className="space-y-2">
        {preflight.checks.map((c) => (
          <li key={c.id} className="flex items-start gap-2 leading-5">
            <span className="mt-0.5">{mark[c.state]}</span>
            <span className="w-28 shrink-0 font-medium">{c.label}</span>
            <span className="text-muted-foreground">{c.detail}</span>
          </li>
        ))}
      </ul>
      {/* Advisory holdouts (preflight.askAdvisory): the factory answers pass or fail for the whole advisory set, a few
          times over the module's life. The deciding holdouts run only at Gate 5 and can't be asked about. A budget of 0 is
          the factory turning it off, and the row goes. */}
      {M4.holdouts.budget > 0 ? (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 pt-2.5 text-xs">
          <span className="min-w-0 flex-1 text-pretty text-muted-foreground" aria-live="polite">
            {advisory.state === 'running'
              ? 'The factory is running the advisory hidden tests…'
              : advisory.state === 'pass'
                ? `All ${M4.holdouts.advisory} advisory hidden tests pass. Gate 5’s ${M4.holdouts.deciding} deciding tests still run only at hand back.`
                : advisory.state === 'fail'
                  ? 'Not all advisory hidden tests pass. Which one stays hidden: look at the edge cases your locked tests don’t cover.'
                  : advisory.left < 1
                    ? 'No questions left for this module. The deciding tests still run at hand back.'
                    : `You can ask whether the ${M4.holdouts.advisory} advisory hidden tests pass. They don’t decide; Gate 5’s ${M4.holdouts.deciding} do.`}
          </span>
          <span className="text-muted-foreground tabular-nums">
            {advisory.left} of {M4.holdouts.budget} questions left for this module
          </span>
          <Button
            size="sm"
            variant="ghost"
            onClick={askAdvisory}
            disabled={advisory.left < 1 || advisory.state === 'running'}
          >
            Ask the factory
          </Button>
        </div>
      ) : null}
    </div>
  )
}

/** The most rows the Log draws: the newest. The whole log is kept and sent at hand back. */
const LOG_ROWS = 500

/** A hash, shortened the way the desk shows it: its first and last four characters. */
const shortHash = (h: string) => (h.length > 12 ? `${h.slice(0, 4)}…${h.slice(-4)}` : h)

const clock = (iso: string) =>
  new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit' })

/**
 * The session's log, newest first. In the desktop app it's the engine's own log, live; in a browser (or with no
 * session open in the engine) it's the demo's.
 */
export function LogPane() {
  const { live } = useDesk()
  if (live.state === 'live') {
    const { view, reconnecting } = live
    const rows = view.events.slice(-LOG_ROWS).reverse()
    return (
      <div className="px-4 py-3">
        {view.broken ? (
          <Alert layout="inline" title="The log’s record doesn’t check">
            An event isn’t chained to the one before it. Nothing from this session can be handed back until it’s looked
            at.
          </Alert>
        ) : null}
        <p className="mb-2 text-xs text-muted-foreground">
          <span className="tabular-nums">{view.events.length.toLocaleString('en-US')}</span> events · newest first
          {view.head ? (
            <>
              {' '}
              · head <span className="font-mono">{shortHash(view.head)}</span>
            </>
          ) : null}{' '}
          {view.events.length > LOG_ROWS ? ` · showing the newest ${LOG_ROWS}` : ''} ·{' '}
          {reconnecting ? 'reconnecting to the engine…' : 'live from the engine'}
        </p>
        <Table>
          <tbody>
            {rows.map((e) => (
              <tr key={e.seq} className="align-top">
                <td className="py-2 pr-4 font-mono text-xs text-muted-foreground tabular-nums">{e.seq}</td>
                <td className="py-2 pr-4 font-mono text-xs text-muted-foreground tabular-nums">{clock(e.at)}</td>
                <td className="py-2 pr-4 font-medium">{e.type}</td>
                <td className="py-2 text-foreground-2">{describeEvent(e)}</td>
              </tr>
            ))}
          </tbody>
        </Table>
      </div>
    )
  }
  const note =
    live.state === 'none'
      ? 'The engine has no session open, so this is the demo’s log.'
      : live.state === 'failed'
        ? `Couldn’t follow the engine’s log (${live.failure.message}), so this is the demo’s.`
        : null
  return (
    <div className="px-4 py-3">
      {note ? <p className="mb-2 text-xs text-muted-foreground">{note}</p> : null}
      <p className="mb-2 text-xs text-muted-foreground">
        <span className="tabular-nums">{M4.logEvents.toLocaleString('en-US')}</span> events · newest first · head{' '}
        <span className="font-mono">{M4.logHead}</span> · append-only, sent in full at hand back
      </p>
      <Table>
        <tbody>
          {M4.log.map((r) => (
            <tr key={r.seq} className="align-top">
              <td className="py-2 pr-4 font-mono text-xs text-muted-foreground tabular-nums">{r.seq}</td>
              <td className="py-2 pr-4 font-mono text-xs text-muted-foreground tabular-nums">{r.at}</td>
              <td className="py-2 pr-4 font-medium">{r.kind}</td>
              <td className="py-2 text-foreground-2">{r.text}</td>
            </tr>
          ))}
        </tbody>
      </Table>
    </div>
  )
}
