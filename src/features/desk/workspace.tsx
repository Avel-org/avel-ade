import { Link } from '@tanstack/react-router'
import {
  Check,
  ChevronDown,
  ChevronRight,
  File,
  Folder,
  FolderOpen,
  Lock,
  MailCheck,
  PanelLeftClose,
  Plus,
  Settings,
  X,
} from 'lucide-react'

import { PersonAvatar } from '@/components/brand/avatar'
import { Button } from '@/components/ui/button'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { ScrollArea } from '@/components/ui/scroll-area'
import { FILES } from '@/demo/files'
import { M4, type TreeNode } from '@/demo/m4'
import { matchesGlob } from '@/lib/glob'
import { cn } from '@/lib/utils'

import { useDesk } from './desk-context'

import { Led } from '@/components/instruments'
import { GroupHead, Panel } from '@/components/panel'
import { RowButton } from '@/components/ui/row-button'

function Group({ title, meta, children }: { title: string; meta?: React.ReactNode; children: React.ReactNode }) {
  return (
    <Collapsible defaultOpen className="group/fold border-b border-line-row pb-2.5">
      <CollapsibleTrigger className="flex w-full items-center rounded-md outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50">
        <ChevronDown
          aria-hidden="true"
          className="ml-2.5 size-4 text-muted-foreground transition-transform group-data-[state=closed]/fold:-rotate-90"
        />
        <GroupHead meta={meta}>{title}</GroupHead>
      </CollapsibleTrigger>
      <CollapsibleContent>{children}</CollapsibleContent>
    </Collapsible>
  )
}

function Tree({ nodes, depth = 0, base = '' }: { nodes: TreeNode[]; depth?: number; base?: string }) {
  const { openFile, notify, active } = useDesk()
  return (
    <ul aria-label={depth ? undefined : 'Files'}>
      {nodes.map((n) =>
        n.children ? (
          <Collapsible asChild key={n.name} defaultOpen={depth < 2 || n.open}>
            <li className="group/dir">
              <CollapsibleTrigger
                className="flex h-8 w-full items-center gap-1.5 rounded-md pr-2 outline-none hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50"
                style={{ paddingLeft: 8 + depth * 14 }}
              >
                <ChevronRight
                  aria-hidden="true"
                  className="size-3.5 text-muted-foreground transition-transform group-data-[state=open]/dir:rotate-90"
                />
                <Folder
                  aria-hidden="true"
                  className="size-4 text-muted-foreground group-data-[state=open]/dir:hidden"
                />
                <FolderOpen
                  aria-hidden="true"
                  className="hidden size-4 text-muted-foreground group-data-[state=open]/dir:block"
                />
                <span>{n.name}</span>
              </CollapsibleTrigger>
              <CollapsibleContent>
                <Tree nodes={n.children} depth={depth + 1} base={base + n.name + '/'} />
              </CollapsibleContent>
            </li>
          </Collapsible>
        ) : (
          <li key={n.name}>
            <RowButton
              aria-current={active === base + n.name ? 'page' : undefined}
              onClick={() =>
                FILES.some((f) => f.path === base + n.name)
                  ? openFile(base + n.name)
                  : notify(`${n.name} is outside this demo: only the refunds module and its tests are here.`)
              }
              className="h-8 gap-1.5 py-0 pr-2 font-mono text-ui"
              style={{ paddingLeft: 8 + depth * 14 + 20 }}
            >
              {/* Protected files come from the work order, the same list Gate 3 enforces. */}
              {matchesGlob(base + n.name, M4.protected) ? (
                <Lock aria-label="protected" className="size-3.5 text-muted-foreground" />
              ) : (
                <File aria-hidden="true" className="size-3.5 text-muted-foreground" />
              )}
              <span className="flex-1 truncate">{n.name}</span>
              {n.mark ? <span className="text-xs text-muted-foreground">{n.mark}</span> : null}
            </RowButton>
          </li>
        ),
      )}
    </ul>
  )
}

export function Workspace({ className, onHide }: { className?: string; onHide: () => void }) {
  const { fixed, notify, openSheet } = useDesk()
  const passed = fixed ? M4.tests.length : M4.tests.filter((t) => t.pass).length
  return (
    <Panel
      className={className}
      data-glass-surface="clear"
      data-glass-sheet=""
      heading="Workspace"
      aria-label="Workspace"
      actions={
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="New session"
          onClick={() =>
            notify('New sessions start from a module the factory assigns you. None are waiting in this demo.')
          }
        >
          <Plus />
        </Button>
      }
    >
      <ScrollArea className="flex-1">
        <Group title="Sessions" meta="1 live">
          <ul className="px-2">
            {M4.sessions.map((s) => (
              <li key={s.name}>
                {s.live ? (
                  <span
                    aria-current="page"
                    className="flex h-9 items-center gap-2.5 rounded-md bg-accent px-2.5 font-medium"
                  >
                    <Led state="live" className="size-2" />
                    <span className="flex flex-1 items-baseline gap-2.5">
                      <span className="flex-1 truncate">{s.name}</span>
                      <span className="text-xs text-muted-foreground">{s.state}</span>
                    </span>
                  </span>
                ) : (
                  // A handed-back session opens its receipt.
                  <Link
                    to="/receipt/$mission/$module"
                    params={{ mission: 'm-booking', module: s.name.split(' ')[0] }}
                    className="flex h-9 items-center gap-2.5 rounded-md px-2.5 outline-none hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50"
                  >
                    <Led state="off" className="size-2" />
                    <span className="flex flex-1 items-baseline gap-2.5">
                      <span className="flex-1 truncate">{s.name}</span>
                      <span className="text-xs text-muted-foreground">{s.state}</span>
                    </span>
                  </Link>
                )}
              </li>
            ))}
          </ul>
        </Group>

        <Group title="Acceptance tests · locked" meta={`${passed} of ${M4.tests.length}`}>
          <ul className="space-y-1.5 px-3">
            {M4.tests.map((t) => (
              <li key={t.name} className="flex gap-2 leading-5">
                {t.pass || fixed ? (
                  <Check aria-label="passes" className="mt-0.5 size-4 shrink-0 text-ok-foreground" />
                ) : (
                  <X aria-label="fails" className="mt-0.5 size-4 shrink-0 text-destructive-foreground" />
                )}
                <span className={cn(!(t.pass || fixed) && 'font-medium')}>{t.name}</span>
              </li>
            ))}
          </ul>
          <p className="mt-2.5 flex items-center gap-2 px-3 text-xs leading-5 text-muted-foreground">
            <MailCheck aria-hidden="true" className="size-4 shrink-0" />
            <span>
              {M4.holdouts.deciding} hidden tests · run only by the factory
              <span className="sr-only">: you see the count, never the tests</span>
            </span>
          </p>
        </Group>

        <Group title="Files" meta={<span className="font-mono text-xs">{M4.owned}</span>}>
          <div className="px-2">
            <Tree nodes={M4.tree} />
          </div>
        </Group>
      </ScrollArea>

      <footer className="flex items-center gap-2.5 border-t border-line-row p-3">
        <PersonAvatar initials="OP" />
        <span className="min-w-0 flex-1">
          <span className="block truncate font-semibold">Operator</span>
          <span className="block truncate text-xs text-muted-foreground">Owner · driving M4</span>
        </span>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Settings"
          onClick={() => openSheet('settings', 'appearance')}
        >
          <Settings />
        </Button>
        <Button variant="ghost" size="icon-sm" aria-label="Hide the workspace (Ctrl+B)" onClick={onHide}>
          <PanelLeftClose />
        </Button>
      </footer>
    </Panel>
  )
}
