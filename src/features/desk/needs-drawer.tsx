import { Link } from '@tanstack/react-router'
import { useState } from 'react'

import { Led } from '@/components/instruments'
import { AvelA } from '@/components/presence'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { MISSIONS } from '@/demo/start'

import { useDesk } from './desk-context'
import { inScope, type NeedGo, type NeedItem, type NeedKind, type NeedScope } from './needs'

const KINDS: { id: NeedKind; label: string; empty: string }[] = [
  { id: 'needs', label: 'Needs you', empty: 'Your decisions are clear. When an agent stops for you, it lands here.' },
  { id: 'progress', label: 'In progress', empty: 'Nothing is running.' },
  { id: 'closed', label: 'Closed', empty: 'Nothing closed yet.' },
]
const SCOPES: { id: NeedScope; label: string }[] = [
  { id: 'module', label: 'This module' },
  { id: 'mission', label: 'This mission' },
  { id: 'all', label: 'All' },
]
const LAMP = { needs: 'needs', progress: 'live', closed: 'off' } as const

/**
 * The drawer behind the YOU lamp: what waits on you, what's under way and what's done, for this module, this mission
 * or all of them. Each item says where it is and takes you there. It only reads: answering happens where the thing is.
 */
export function NeedsDrawer({ items, onGo }: { items: NeedItem[]; onGo: (go: NeedGo) => void }) {
  const { sheet, openSheet } = useDesk()
  const [scope, setScope] = useState<NeedScope>('module')
  const [kind, setKind] = useState<NeedKind>('needs')
  const shown = inScope(items, scope)

  return (
    <Sheet open={sheet === 'needs'} onOpenChange={(o) => !o && openSheet(null)}>
      <SheetContent aria-describedby="needs-desc" className="w-[min(420px,calc(100vw-1rem))]">
        <SheetHeader>
          <SheetTitle>Needs you</SheetTitle>
          <SheetDescription id="needs-desc">
            {MISSIONS[0].name}. Answer where each one is; this list only points.
          </SheetDescription>
        </SheetHeader>
        <div className="px-4">
          <ToggleGroup
            type="single"
            value={scope}
            onValueChange={(v) => v && setScope(v as NeedScope)}
            aria-label="Show"
            className="grid w-full grid-cols-3"
          >
            {SCOPES.map((s) => (
              <ToggleGroupItem key={s.id} value={s.id} className="justify-center text-xs">
                {s.label}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </div>
        <Tabs value={kind} onValueChange={(v) => setKind(v as NeedKind)} className="min-h-0 flex-1">
          <TabsList aria-label="What" className="h-11 shrink-0 border-b border-line-row px-3">
            {KINDS.map((k) => {
              const n = shown.filter((i) => i.kind === k.id).length
              return (
                <TabsTrigger key={k.id} value={k.id}>
                  {k.label} <span className="text-muted-foreground tabular-nums">{n}</span>
                </TabsTrigger>
              )
            })}
          </TabsList>
          {KINDS.map((k) => {
            const list = shown.filter((i) => i.kind === k.id)
            return (
              <TabsContent key={k.id} value={k.id} className="overflow-auto p-4">
                {list.length ? (
                  <ul className="divide-y divide-line-row">
                    {list.map((i) => (
                      <li key={i.kind + i.id} className="flex items-center gap-3 py-2.5">
                        <Led state={LAMP[i.kind]} className="size-2" />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate">{i.title}</span>
                          <span className="block truncate text-xs text-muted-foreground">{i.where}</span>
                        </span>
                        {i.go?.startsWith('receipt:') ? (
                          <Button asChild size="sm" variant="ghost">
                            <Link
                              to="/receipt/$mission/$module"
                              params={{ mission: MISSIONS[0].id, module: i.go.slice(8) }}
                            >
                              Receipt
                            </Link>
                          </Button>
                        ) : i.go ? (
                          <Button
                            size="sm"
                            variant={i.kind === 'needs' ? 'needs' : 'ghost'}
                            onClick={() => {
                              openSheet(null)
                              onGo(i.go!)
                            }}
                          >
                            {i.kind === 'needs' ? 'Answer' : 'Show'}
                          </Button>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <div className="flex flex-col items-center gap-3 py-10 text-center">
                    <AvelA state={k.id === 'needs' ? 'idle' : 'paused'} size={72} />
                    <p className="font-medium">{k.id === 'needs' ? 'Nothing needs you' : k.label}</p>
                    <p className="max-w-64 text-ui leading-5 text-muted-foreground">{k.empty}</p>
                  </div>
                )}
              </TabsContent>
            )
          })}
        </Tabs>
      </SheetContent>
    </Sheet>
  )
}
