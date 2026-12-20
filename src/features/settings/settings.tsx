import { Plus } from 'lucide-react'
import { useState } from 'react'

import { FACTORY_CONTRACT } from '@/contract/factory'
import { AgentAvatar } from '@/components/brand/avatar'
import { ProviderIcon } from '@/components/brand/provider-icon'
import { Button } from '@/components/ui/button'
import { CodeView } from '@/features/editor/code-view'
import { Kbd } from '@/components/ui/kbd'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { M4 } from '@/demo/m4'
import { readMotion } from '@/lib/motion'
import type { GlassSettings } from '@/features/glass/glass'
import type { GlassLook, GlassTools } from '@/features/glass/use-glass'
import type { ThemeChoice } from '@/features/themes/themes'

import { type SettingsSection, useDesk } from '@/features/desk/desk-context'

import { AddAgent } from './add-agent'
import { Appearance } from './appearance'
import { AgentAccess } from './agent-access'
import { CharacterBuilder } from './character-builder'
import { DeviceSection } from './device-section'
import { Group, Row } from './parts'

// Every key the desk answers to, in one place (the palette shows none of them).
const SHORTCUTS: { group: string; keys: [string, string][] }[] = [
  {
    group: 'Find',
    keys: [
      ['Commands', 'Ctrl K'],
      ['Go to file', 'Ctrl P'],
    ],
  },
  {
    group: 'Panels',
    keys: [
      ['Workspace', 'Ctrl B'],
      ['Output panel', 'Ctrl J'],
      ['Agent', 'Ctrl Alt B'],
      ['Only the code', 'Ctrl \\'],
      ['Resize a panel from its edge (or drag it)', '← →'],
    ],
  },
  {
    group: 'Editing',
    keys: [
      ['Accept a suggestion', 'Ctrl ↵'],
      ['Leave only the code', 'Esc'],
    ],
  },
]

export function Settings({
  theme,
  onTheme,
  glass,
  onGlass,
  glassLook,
  glassTools,
}: {
  theme: ThemeChoice
  onTheme: (t: ThemeChoice) => void
  glass: GlassSettings
  onGlass: (patch: Partial<GlassSettings>) => void
  glassLook: GlassLook
  glassTools: GlassTools
}) {
  const { sheet, openSheet, settingsSection, mode, notify } = useDesk()
  const { agents: ready, addAgent, roles } = useDesk()
  // `adding` names the agent being set up, or null for the list.
  const [adding, setAdding] = useState<string | null>(null)
  const roleOf = (name: string) => (name === roles.driver ? 'Driver' : name === roles.advisor ? 'Advisor' : 'Ready')
  const agents = [
    ...ready.map((a) => ({ ...a, role: roleOf(a.name) })),
    // "Any ACP agent" is the Add button below, not a row.
    ...M4.agents.filter(
      (a) => a.role === 'Set up' && a.name !== 'Any ACP agent' && !ready.some((n) => n.name === a.name),
    ),
  ]
  // The settings file shows what these screens change. Read-only here: edit through the screens.
  const json = JSON.stringify(
    {
      theme,
      motion: readMotion(),
      glass,
      telemetry: false,
      factoryContract: FACTORY_CONTRACT, // the contract version this ADE was built against
      agents: agents.filter((a) => a.role !== 'Set up').map((a) => ({ name: a.name, via: a.via, role: a.role })),
      mode,
    },
    null,
    2,
  )
  return (
    <Sheet open={sheet === 'settings'} onOpenChange={(o) => !o && openSheet(null)}>
      <SheetContent aria-describedby="settings-desc" className="w-[min(640px,calc(100vw-1rem))]">
        <SheetHeader>
          <SheetTitle>Settings</SheetTitle>
          <SheetDescription id="settings-desc">Kept on this device. Nothing is sent anywhere.</SheetDescription>
        </SheetHeader>
        <Tabs
          value={settingsSection}
          onValueChange={(v) => openSheet('settings', v as SettingsSection)}
          className="min-h-0 flex-1"
        >
          <TabsList aria-label="Settings sections" className="h-11 shrink-0 px-3">
            <TabsTrigger value="appearance">Appearance</TabsTrigger>
            <TabsTrigger value="agents">Coding agents</TabsTrigger>
            <TabsTrigger value="device">This device</TabsTrigger>
            <TabsTrigger value="shortcuts">Shortcuts</TabsTrigger>
            <TabsTrigger value="file">settings.json</TabsTrigger>
          </TabsList>

          <TabsContent value="appearance" className="overflow-auto p-5">
            <Appearance
              theme={theme}
              onTheme={onTheme}
              glass={glass}
              onGlass={onGlass}
              glassLook={glassLook}
              glassTools={glassTools}
            />
          </TabsContent>

          <TabsContent value="agents" className="space-y-6 overflow-auto p-5">
            {adding ? (
              <AddAgent
                key={adding}
                preset={adding}
                onCancel={() => setAdding(null)}
                onAdd={(a) => {
                  addAgent({ name: a.name, via: a.command })
                  setAdding(null)
                  notify(`${a.name} is ready. Make it driver or advisor from the people button on the agent pane.`)
                }}
              />
            ) : (
              <>
                <Group
                  title="Your coding agents"
                  list
                  description="Each runs with your own account in its own tool. AVEL starts it and reads what it does; it never reads another tool’s credential files."
                >
                  {agents.map((a) => (
                    <Row
                      as="li"
                      key={a.name}
                      lead={
                        a.role === 'Set up' ? (
                          <AgentAvatar size={28} />
                        ) : (
                          <CharacterBuilder name={a.name} tool={'tool' in a ? a.tool : undefined} />
                        )
                      }
                      label={a.name}
                      hint={
                        <span className="flex items-center gap-1.5 truncate">
                          <ProviderIcon tool={'tool' in a && a.tool ? a.tool : a.name} size={12} />
                          {a.via}
                        </span>
                      }
                    >
                      {a.role === 'Set up' ? (
                        <Button size="sm" onClick={() => setAdding(a.name)}>
                          Set up…
                        </Button>
                      ) : (
                        <span className="tracking-label font-mono text-label text-muted-foreground">
                          {a.role.toUpperCase()}
                        </span>
                      )}
                    </Row>
                  ))}
                  <li className="px-2 py-1.5">
                    <Button variant="ghost" size="sm" onClick={() => setAdding('Any ACP agent')}>
                      <Plus aria-hidden="true" /> Add a coding agent…
                    </Button>
                  </li>
                </Group>
                <AgentAccess />
              </>
            )}
          </TabsContent>

          <TabsContent value="device" className="overflow-auto p-5">
            <DeviceSection />
          </TabsContent>

          <TabsContent value="shortcuts" className="space-y-6 overflow-auto p-5">
            {SHORTCUTS.map(({ group, keys }) => (
              <Group key={group} title={group}>
                {keys.map(([what, combo]) => (
                  <Row key={what} label={what} className="min-h-11">
                    <span className="flex gap-1">
                      {combo.split(' ').map((k) => (
                        <Kbd key={k}>{k}</Kbd>
                      ))}
                    </span>
                  </Row>
                ))}
              </Group>
            ))}
            <p className="px-1 text-xs text-muted-foreground">On a Mac, Cmd in place of Ctrl.</p>
          </TabsContent>

          <TabsContent value="file" className="flex min-h-0 flex-col">
            <p className="flex h-10 shrink-0 items-center gap-2 border-b border-line-row px-5 text-xs text-muted-foreground">
              <span className="font-mono text-foreground">settings.json</span>
              <span aria-hidden="true">·</span>
              read only: change these in the other tabs
            </p>
            <CodeView path="settings.json" value={json} language="json" readOnly />
          </TabsContent>
        </Tabs>
      </SheetContent>
    </Sheet>
  )
}
