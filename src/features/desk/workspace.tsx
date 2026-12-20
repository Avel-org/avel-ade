import { Link } from '@tanstack/react-router'
import {
  Check,
  ChevronDown,
  ChevronRight,
  Folder,
  FolderOpen,
  MailCheck,
  PanelLeftClose,
  Settings,
  X,
} from 'lucide-react'

import { PersonAvatar } from '@/components/brand/avatar'
import { FileIcon } from '@/components/file-icon'
import { Button } from '@/components/ui/button'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { ScrollArea } from '@/components/ui/scroll-area'
import { FILES } from '@/demo/files'
import { M4, type TreeNode } from '@/demo/m4'
import { matchesGlob } from '@/lib/glob'
import { cn } from '@/lib/utils'

import { useDesk } from './desk-context'

import { GroupHead, Panel } from '@/components/panel'
import { RowButton } from '@/components/ui/row-button'

function Group({ title, meta, children }: { title: string; meta?: React.ReactNode; children: React.ReactNode }) {
  return (
    <Collapsible defaultOpen className="group/fold pb-4">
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
    <ul aria-label={depth ? undefined : 'Files'} className={depth ? undefined : 'group/tree'}>
      {nodes.map((n) =>
        n.children ? (
          <Collapsible asChild key={n.name} defaultOpen={depth < 2 || n.open}>
            <li className="group/dir">
              <CollapsibleTrigger
                className="flex h-7 w-full items-center gap-1.5 rounded-md pr-2 text-ui outline-none hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50"
                style={{ paddingLeft: 8 + depth * 12 }}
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
              <CollapsibleContent className="relative">
                {/* an indent guide under the folder's chevron, brighter while the pointer is over the tree */}
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-0.5 w-px bg-line-row transition-colors group-hover/tree:bg-foreground/15"
                  style={{ left: 8 + depth * 12 + 7 }}
                />
                <Tree nodes={n.children} depth={depth + 1} base={base + n.name + '/'} />
              </CollapsibleContent>
            </li>
          </Collapsible>
        ) : (
          <li key={n.name}>
            <RowButton
              aria-current={active === base + n.name ? 'page' : undefined}
              // Only the module's files and its tests open in this demo; the rest show quieter, and say why.
              title={FILES.some((f) => f.path === base + n.name) ? undefined : 'Not in this demo'}
              onClick={() =>
                FILES.some((f) => f.path === base + n.name)
                  ? openFile(base + n.name)
                  : notify(`${n.name} isn’t in this demo. Only the refunds module and its tests open here.`)
              }
              className={cn(
                'h-7 gap-1.5 py-0 pr-2 text-ui',
                !FILES.some((f) => f.path === base + n.name) && 'text-muted-foreground',
              )}
              style={{ paddingLeft: 8 + depth * 12 + 20 }}
            >
              {/* Protected files come from the work order, the same list Gate 3 enforces. */}
              <FileIcon name={n.name} locked={matchesGlob(base + n.name, M4.protected)} />
              <span className="flex-1 truncate">{n.name}</span>
              {n.mark ? (
                <span title="Changed, not committed" className="font-mono text-label text-muted-foreground">
                  {n.mark}
                </span>
              ) : null}
            </RowButton>
          </li>
        ),
      )}
    </ul>
  )
}

export function Workspace({ className, onHide }: { className?: string; onHide: () => void }) {
  const { fixed, openSheet } = useDesk()
  const passed = fixed ? M4.tests.length : M4.tests.filter((t) => t.pass).length
  return (
    <Panel
      className={className}
      data-glass-surface="clear"
      data-glass-sheet=""
      heading="Workspace"
      aria-label="Workspace"
    >
      <ScrollArea className="flex-1">
        <Group title="Sessions">
          <ul className="space-y-0.5 px-2">
            {M4.sessions.map((s) => (
              <li key={s.name}>
                {s.live ? (
                  <span
                    aria-current="page"
                    className="flex h-8 items-center gap-2.5 rounded-md bg-accent px-2.5 text-ui font-medium"
                  >
                    <span aria-hidden="true" className="size-1.5 shrink-0 rounded-full bg-ok-foreground" />
                    <span className="flex flex-1 items-baseline gap-2.5">
                      <span className="flex-1 truncate">{s.name}</span>
                      <span className="text-xs font-normal text-muted-foreground">{s.state}</span>
                    </span>
                  </span>
                ) : (
                  // A handed-back session opens its receipt.
                  <Link
                    to="/receipt/$mission/$module"
                    params={{ mission: 'm-booking', module: s.name.split(' ')[0] }}
                    className="flex h-8 items-center gap-2.5 rounded-md px-2.5 text-ui outline-none hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50"
                  >
                    <span aria-hidden="true" className="size-1.5 shrink-0 rounded-full bg-dim" />
                    <span className="flex flex-1 items-baseline gap-2.5">
                      <span className="flex-1 truncate">{s.name}</span>
                      <span className="text-xs font-normal text-muted-foreground">{s.state}</span>
                    </span>
                  </Link>
                )}
              </li>
            ))}
          </ul>
        </Group>

        <Group title="Acceptance tests · locked" meta={`${passed} of ${M4.tests.length}`}>
          <ul className="space-y-2 px-3 text-ui">
            {M4.tests.map((t) => (
              <li key={t.name} className="flex gap-2 leading-snug text-pretty">
                {t.pass || fixed ? (
                  <Check aria-label="passes" className="mt-0.5 size-3.5 shrink-0 text-ok-foreground" />
                ) : (
                  <X aria-label="fails" className="mt-0.5 size-3.5 shrink-0 text-destructive-foreground" />
                )}
                <span className={cn(t.pass || fixed ? 'text-foreground-2' : 'text-foreground')}>{t.name}</span>
              </li>
            ))}
          </ul>
          <p className="mt-2.5 flex items-center gap-2 px-3 text-xs leading-5 text-muted-foreground">
            <MailCheck aria-hidden="true" className="size-3.5 shrink-0" />
            <span>
              {M4.holdouts.deciding} hidden tests, run only by the factory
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

      <footer className="flex items-center gap-2.5 px-3 py-2.5">
        <PersonAvatar initials="YO" />
        <span className="flex min-w-0 flex-1 items-baseline gap-1.5 truncate">
          <span className="font-medium">You</span>
          <span className="text-xs text-muted-foreground">Operator</span>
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
