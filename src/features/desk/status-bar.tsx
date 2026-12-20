import { Check, Circle, Eye, GitBranch, Monitor, RotateCcw, X } from 'lucide-react'
import { useEffect, useState } from 'react'

import { M4 } from '@/demo/m4'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import type { GlassSettings } from '@/features/glass/glass'
import { setPeek } from '@/features/glass/use-glass'
import { cn } from '@/lib/utils'
import { THEMES, type ThemeChoice } from '@/features/themes/themes'

import { useDesk } from './desk-context'

import { Lcd, Led, LedRow } from '@/components/instruments'
import { Button } from '@/components/ui/button'

export function StatusBar({
  theme,
  onTheme,
  glass,
  needs,
}: {
  theme: ThemeChoice
  onTheme: (t: ThemeChoice) => void
  glass: GlassSettings
  /** how many things in this module wait on you (the YOU lamp) */
  needs: number
}) {
  // A recovery is worth a glance, not a banner: it shows here for 20 seconds, and stays in the log.
  const [recovered, setRecovered] = useState(true)
  useEffect(() => {
    const t = setTimeout(() => setRecovered(false), 20000)
    return () => clearTimeout(t)
  }, [])
  const { fixed, showOutput, notice, preflight, demo, openSheet } = useDesk()
  return (
    <footer
      data-glass-surface="clear"
      data-bar="status"
      aria-label="Status bar"
      className="flex h-9 shrink-0 items-center gap-4 overflow-hidden px-4 text-xs whitespace-nowrap text-muted-foreground"
    >
      <span className="flex items-center gap-1.5 max-xl:hidden">
        <Monitor aria-hidden="true" className="size-3.5" />
        Your machine · sandboxed
      </span>
      <span className="flex items-center gap-1.5">
        <GitBranch aria-hidden="true" className="size-3.5" />
        <span className="font-mono">{M4.branch}</span>
      </span>
      <Button
        variant="link"
        size="inline"
        onClick={() => showOutput(fixed ? 'tests' : 'problems')}
        title="Open the output panel (Ctrl+J)"
        className={cn('gap-1 font-normal', fixed ? 'text-muted-foreground' : 'text-destructive-foreground')}
      >
        {fixed ? (
          <>
            <Check aria-hidden="true" className="size-3.5" />
            No problems
            <span className="text-muted-foreground max-lg:hidden">· tests 3 passed</span>
          </>
        ) : (
          <>
            <X aria-hidden="true" className="size-3.5" />1 problem
            <span className="text-muted-foreground max-lg:hidden">· tests 2 passed, 1 failed</span>
          </>
        )}
      </Button>
      {/* The YOU lamp: lit (in the accent) only while something here waits on you. Opens the Needs you drawer. */}
      <Button
        variant="link"
        size="inline"
        onClick={() => openSheet('needs')}
        title="What needs you, what's running, what's done"
        className="tracking-label font-mono text-label font-normal"
      >
        <Led state={needs ? 'needs' : 'off'} className="size-2" />
        YOU
        <Lcd size="sm">{needs}</Lcd>
        {/* read out as "YOU 2 waiting on you": the visible words first, so voice control can say what it sees */}
        <span className="sr-only">{needs ? 'waiting on you' : 'nothing waits on you'}</span>
      </Button>
      <LedRow
        items={[
          { label: 'TYPE', state: 'ok', title: 'Typecheck passes' },
          { label: 'LINT', state: 'ok', title: 'Lint passes' },
          fixed
            ? { label: 'TEST', state: 'ok', title: 'Locked tests pass here' }
            : { label: 'TEST', state: 'bad', title: '1 locked test fails' },
          demo === 'preflight-error'
            ? { label: 'PRE', state: 'off', title: 'Pre-flight couldn’t run: nothing was checked' }
            : preflight.passed
              ? {
                  label: 'PRE',
                  state: 'ok',
                  title: 'Pre-flight passed (not verified). Only a factory receipt makes it verified.',
                }
              : preflight.state === 'done'
                ? {
                    label: 'PRE',
                    state: 'bad',
                    title: preflight.stale ? 'Code changed since pre-flight' : 'Pre-flight failed',
                  }
                : { label: 'PRE', state: 'off', title: 'Pre-flight not run yet' },
        ]}
      />
      {demo === 'recovering' ? (
        <output className="flex items-center gap-1.5">
          <RotateCcw aria-hidden="true" className="size-3" />
          Recovering Iyo…
        </output>
      ) : recovered ? (
        <output
          className="flex items-center gap-1.5 max-lg:hidden"
          title="The agent’s process restarted; nothing was lost. It’s in the log."
        >
          <RotateCcw aria-hidden="true" className="size-3" />
          Recovered by itself {M4.recovered.at}
        </output>
      ) : null}
      <span className="flex items-center gap-1.5 max-2xl:hidden">
        <Circle aria-hidden="true" className="size-3" />
        Log saved · {M4.logEvents.toLocaleString('en-US')} events
      </span>
      {/* Notices: what a click did, said once, read out by screen readers, gone after 5 seconds. */}
      <output aria-live="polite" className="min-w-0 truncate text-foreground">
        {notice}
      </output>
      <span className="ml-auto" />
      {glass.on ? (
        // Peek: hold to see the whole wallpaper (mouse, touch, or Space/Enter while it has focus); let go to return.
        <Button
          variant="ghost"
          size="icon-xs"
          aria-label="Peek at the wallpaper (hold)"
          title="Hold to peek at the wallpaper"
          className="text-inherit hover:text-foreground"
          onPointerDown={() => setPeek(true)}
          onPointerUp={() => setPeek(false)}
          onPointerLeave={() => setPeek(false)}
          onPointerCancel={() => setPeek(false)}
          onKeyDown={(e) => (e.key === ' ' || e.key === 'Enter') && setPeek(true)}
          onKeyUp={() => setPeek(false)}
          onBlur={() => setPeek(false)}
        >
          <Eye aria-hidden="true" className="size-3.5" />
        </Button>
      ) : null}
      <span className="flex items-center gap-1.5">
        <span id="theme-label" className="tracking-label max-lg:sr-only">
          THEME
        </span>
        <Select value={theme} onValueChange={onTheme}>
          <SelectTrigger aria-labelledby="theme-label" size="xs" className="w-36">
            <SelectValue />
          </SelectTrigger>
          <SelectContent side="top" align="end">
            <SelectItem value="system">System</SelectItem>
            {THEMES.map((t) => (
              <SelectItem key={t.id} value={t.id}>
                {t.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </span>
      <span className="max-2xl:hidden">
        <b className="text-foreground">Pre-flight</b> here · <b className="text-foreground">Verified</b> only by a
        factory receipt
      </span>
    </footer>
  )
}
