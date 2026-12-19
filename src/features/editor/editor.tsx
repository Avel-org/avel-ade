import { Lock, PanelBottom, Search, SquareSplitHorizontal, X } from 'lucide-react'
import { useState } from 'react'

import { CodeView } from './code-view'
import { type Side, SuggestionCloud } from './suggestion'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Input } from '@/components/ui/input'
import { enterExitClass, useEnterExit } from '@/lib/motion'
import { cn } from '@/lib/utils'
import { FILES } from '@/demo/files'

import { type OutputTab, useDesk } from '@/features/desk/desk-context'
import { ChangesPane } from './changes-pane'
import { AT, NEW, swap, WINDOW } from './fix'
import { LogPane, PreflightPane, ProblemsPane, TerminalPane, TestsPane } from './output-panes'

const name = (path: string) => path.slice(path.lastIndexOf('/') + 1)

const OUTPUT: { id: OutputTab; label: string }[] = [
  { id: 'terminal', label: 'Terminal' },
  { id: 'changes', label: 'Changes' },
  { id: 'problems', label: 'Problems' },
  { id: 'tests', label: 'Tests' },
  { id: 'preflight', label: 'Pre-flight' },
  { id: 'log', label: 'Log' },
]

export function Editor({ outputOpen, onOutput }: { outputOpen: boolean; onOutput: () => void }) {
  const desk = useDesk()
  const output = useEnterExit(outputOpen)
  const { mode, sugg, setSugg, fixed, tabs, active, setActive, reveal, outputTab, setOutputTab, notify } = desk
  const [side, setSide] = useState<Side>('new')
  // With no agent set up there's nobody to suggest anything.
  const pairing = mode === 'pair' && sugg === 'open' && desk.demo !== 'no-agents'

  const textOf = (path: string) => {
    const f = FILES.find((x) => x.path === path)!
    if (path !== WINDOW) return f.text
    if (fixed || (pairing && side === 'new')) return swap(f.text, NEW)
    return f.text
  }

  return (
    <section
      aria-label="Editor"
      data-glass-surface="frost"
      data-glass-sheet=""
      className="flex min-w-0 flex-1 flex-col overflow-hidden bg-card"
    >
      <Tabs value={active} onValueChange={setActive} className="min-h-0 flex-1">
        <div className="flex h-11 shrink-0 items-stretch border-b border-line-row pr-2">
          <TabsList aria-label="Open files" className="h-full flex-1 gap-0">
            {tabs.map((path) => {
              const f = FILES.find((x) => x.path === path)
              return (
                <TabsTrigger
                  key={path}
                  value={path}
                  title={path}
                  className="border-r border-line-row px-4 font-mono text-ui"
                >
                  {name(path)}
                  {path === WINDOW && (fixed || pairing) ? <span className="text-muted-foreground">M</span> : null}
                  {f?.locked ? (
                    <span className="flex items-center gap-1 font-sans text-xs text-muted-foreground">
                      <Lock aria-hidden="true" className="size-3" />
                      locked
                    </span>
                  ) : null}
                </TabsTrigger>
              )
            })}
          </TabsList>
          <div className="flex items-center gap-1">
            <Button
              variant="ghost"
              size="sm"
              onClick={() =>
                notify(`In the desktop app this opens ${name(active)} in your own editor (VS Code, Cursor…).`)
              }
            >
              Open in your editor
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Output panel (Ctrl+J)"
              title="Output panel (Ctrl+J)"
              aria-pressed={outputOpen}
              onClick={onOutput}
            >
              <PanelBottom />
            </Button>
          </div>
        </div>

        {tabs.map((path) => {
          const f = FILES.find((x) => x.path === path)!
          const here = path === WINDOW && pairing
          return (
            <TabsContent
              key={path}
              value={path}
              className="flex min-h-0 flex-col data-[state=inactive]:hidden"
              forceMount
            >
              <CodeView
                path={path}
                value={textOf(path)}
                readOnly={f.locked || pairing}
                reveal={reveal?.path === path ? reveal : null}
                marks={here ? [{ from: AT, to: AT + 1, kind: side === 'new' ? 'idea' : 'under' }] : []}
                onAccept={pairing ? () => setSugg('accepted') : undefined}
                zone={
                  here
                    ? {
                        after: AT + 1,
                        height: 80,
                        node: (
                          <SuggestionCloud
                            who="Iyo"
                            summary="compare exact times, not calendar days."
                            lines={2}
                            side={side}
                            onFlip={() => setSide((s) => (s === 'new' ? 'old' : 'new'))}
                            onReject={() => setSugg('rejected')}
                            onAccept={() => setSugg('accepted')}
                          />
                        ),
                      }
                    : undefined
                }
              />
            </TabsContent>
          )
        })}
      </Tabs>

      {output.shown ? (
        <Tabs
          value={outputTab}
          onValueChange={(v) => setOutputTab(v as OutputTab)}
          className={cn('h-[38%] min-h-48 shrink-0 border-t border-line-row', enterExitClass(output.phase, 'bottom'))}
        >
          <div className="flex h-11 shrink-0 items-stretch gap-2 border-b border-line-row px-2">
            <TabsList aria-label="Output" className="h-full flex-1">
              {OUTPUT.map((o) => (
                <TabsTrigger key={o.id} value={o.id}>
                  {o.label}
                  {o.id === 'problems' && !fixed ? <Badge>1</Badge> : null}
                  {o.id === 'changes' && fixed && !desk.committed ? <Badge>1</Badge> : null}
                </TabsTrigger>
              ))}
            </TabsList>
            {outputTab === 'terminal' ? (
              <>
                <div className="relative w-40 shrink-0 self-center max-2xl:hidden">
                  <Search
                    aria-hidden="true"
                    className="pointer-events-none absolute top-1/2 left-2 size-3.5 -translate-y-1/2 text-muted-foreground"
                  />
                  <Input size="sm" aria-label="Find in the terminal" placeholder="Find" className="pl-7" />
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  className="self-center"
                  onClick={() => notify('Split terminals come with the desktop app, where the terminal is real.')}
                >
                  <SquareSplitHorizontal />
                  Split
                </Button>
              </>
            ) : null}
            <Button
              variant="ghost"
              size="icon-sm"
              className="self-center"
              aria-label="Close the output panel (Ctrl+J)"
              onClick={onOutput}
            >
              <X />
            </Button>
          </div>
          <TabsContent value="terminal" className="relative m-2 overflow-auto rounded-lg bg-term shadow-inset">
            <TerminalPane />
          </TabsContent>
          <TabsContent value="changes" className="overflow-auto">
            <ChangesPane />
          </TabsContent>
          <TabsContent value="problems" className="overflow-auto">
            <ProblemsPane />
          </TabsContent>
          <TabsContent value="tests" className="overflow-auto">
            <TestsPane />
          </TabsContent>
          <TabsContent value="preflight" className="overflow-auto">
            <PreflightPane />
          </TabsContent>
          <TabsContent value="log" className="overflow-auto">
            <LogPane />
          </TabsContent>
        </Tabs>
      ) : null}
    </section>
  )
}
