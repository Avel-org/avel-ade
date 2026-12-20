import { ArrowUpRight, Check, Copy, Eye, ListChecks, ShieldCheck, X } from 'lucide-react'
import type * as React from 'react'
import { useContext, useState } from 'react'

import { Button } from '@/components/ui/button'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { M4 } from '@/demo/m4'
import type { DeskState } from '@/demo/states'
import { useDesk } from '@/features/desk/desk-context'
import { cn } from '@/lib/utils'

import { AdvisorReview } from './advisor'
import { RailCtx, Row } from './rail'

// The entries a thread shows from the desk's own state: the test run, a blocked write, pre-flight, the advisor's
// review. Each one draws as a plain entry, or as a row on a thread's rail when the thread puts it there (RailCtx).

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
export function Entry({
  icon,
  title,
  meta,
  source,
  children,
  label,
}: {
  icon: React.ReactNode
  title?: React.ReactNode
  meta?: React.ReactNode
  /** a run or check: where its result came from */
  source?: React.ReactNode
  children?: React.ReactNode
  /** what a screen reader calls the entry */
  label: string
}) {
  // an entry always sits on a thread's rail; alone (in a test, say) it draws a bare one
  const onRail = useContext(RailCtx) ?? { rail: { through: [] }, lane: 0 }
  return (
    <Row
      rail={onRail.rail}
      lane={onRail.lane}
      label={label}
      node={
        <span className="flex size-5 items-center justify-center rounded-full bg-card text-muted-foreground ring-1 ring-line-row [&_svg]:size-3">
          {icon}
        </span>
      }
    >
      <div className={cn('min-w-0 space-y-2 py-3 [&>p]:max-w-[68ch]', onRail.lane > 0 && 'pl-5')}>
        {title || meta || source ? (
          <p className="flex min-w-0 items-baseline gap-2">
            {title ? <span className="font-medium">{title}</span> : null}
            {meta ? <span className="truncate text-xs text-muted-foreground">{meta}</span> : null}
            {source}
          </p>
        ) : null}
        {children}
      </div>
    </Row>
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

/** The driver tried to write outside what it owns: refused, and you decide whether it may read that one file. */
export function Boundary() {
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
export function TestRun() {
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
export function Preflight() {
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
export function Review() {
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
