import { ExternalLink, File as FileIcon, FileCode2, FlaskConical, Lock, X } from 'lucide-react'
import { type ReactNode, useState } from 'react'

import { CodeView } from './code-view'
import { type Side, SuggestionCloud } from './suggestion'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { enterExitClass, useEnterExit } from '@/lib/motion'
import { cn } from '@/lib/utils'
import { FILES } from '@/demo/files'

import { type OutputTab, useDesk } from '@/features/desk/desk-context'
import { ChangesPane } from './changes-pane'
import { AT, NEW, swap, WINDOW } from './fix'
import { LogPane, PreflightPane, ProblemsPane, TerminalPane, TestsPane } from './output-panes'

const name = (path: string) => path.slice(path.lastIndexOf('/') + 1)

/** A file's kind in its tab: code, a test, or anything else. Shape, not colour, tells them apart. */
function FileGlyph({ path }: { path: string }) {
  const n = name(path)
  const Icon = /\.(spec|test)\./.test(n) ? FlaskConical : /\.[cm]?[jt]sx?$/.test(n) ? FileCode2 : FileIcon
  return <Icon aria-hidden="true" className="size-3.5 text-muted-foreground" />
}

const OUTPUT: { id: OutputTab; label: string }[] = [
  { id: 'terminal', label: 'Terminal' },
  { id: 'changes', label: 'Changes' },
  { id: 'problems', label: 'Problems' },
  { id: 'tests', label: 'Tests' },
  { id: 'preflight', label: 'Pre-flight' },
  { id: 'log', label: 'Log' },
]

export function Editor({
  outputOpen,
  onOutput,
  outputHeight,
  outputHandle,
}: {
  outputOpen: boolean
  onOutput: () => void
  /** the output panel's height, in px (resized from its top edge) */
  outputHeight: number
  /** the output panel's top edge, which resizes it */
  outputHandle?: ReactNode
}) {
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
        <div data-bar="files" className="flex h-11 shrink-0 items-stretch pr-2">
          <TabsList aria-label="Open files" className="h-full flex-1 gap-0">
            {tabs.map((path) => {
              const f = FILES.find((x) => x.path === path)
              return (
                <TabsTrigger key={path} value={path} title={path} className="gap-2 px-4 text-ui">
                  <FileGlyph path={path} />
                  {name(path)}
                  {path === WINDOW && (fixed || pairing) ? (
                    <span title="Changed, not committed" className="flex items-center">
                      <span aria-hidden="true" className="size-1.5 rounded-full bg-foreground-2" />
                      <span className="sr-only">changed</span>
                    </span>
                  ) : null}
                  {f?.locked ? (
                    <span
                      title="Locked: the factory's acceptance test, read only"
                      className="flex items-center text-muted-foreground"
                    >
                      <Lock aria-hidden="true" className="size-3" />
                      <span className="sr-only">locked</span>
                    </span>
                  ) : null}
                </TabsTrigger>
              )
            })}
          </TabsList>
          <div className="flex min-w-0 items-center gap-2 pl-4">
            {/* where the open file lives, as a quiet path: the tab shows only its name */}
            <span className="truncate font-mono text-label text-muted-foreground max-lg:hidden">
              {active.slice(0, active.lastIndexOf('/') + 1)}
            </span>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Open in your editor"
              title="Open in your editor"
              onClick={() =>
                notify(`In the desktop app this opens ${name(active)} in your own editor (VS Code, Cursor…).`)
              }
            >
              <ExternalLink />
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
                        height: 52,
                        node: (
                          <SuggestionCloud
                            who="Iyo"
                            summary="comparing exact times instead of calendar days"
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
          className={cn(
            'relative max-h-[70%] shrink-0 border-t border-line-row',
            enterExitClass(output.phase, 'bottom'),
          )}
          style={{ height: outputHeight }}
        >
          {outputHandle}
          <div data-bar="output" className="flex h-11 shrink-0 items-stretch gap-2 px-2">
            <TabsList aria-label="Output" className="h-full flex-1">
              {OUTPUT.map((o) => (
                <TabsTrigger key={o.id} value={o.id}>
                  {o.label}
                  {o.id === 'problems' && !fixed ? <Badge>1</Badge> : null}
                  {o.id === 'changes' && fixed && !desk.committed ? <Badge>1</Badge> : null}
                </TabsTrigger>
              ))}
            </TabsList>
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
          <TabsContent value="terminal" className="relative overflow-auto bg-term">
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
