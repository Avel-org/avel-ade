import { useState } from 'react'

import { AgentMark } from '@/components/brand/avatar'
import { ModelIcon, ProviderIcon } from '@/components/brand/provider-icon'
import { Led } from '@/components/instruments'
import { Button } from '@/components/ui/button'
import { Choice } from '@/components/ui/choice'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { Well } from '@/components/ui/well'
import { M4 } from '@/demo/m4'
import { type Agent, useDesk } from '@/features/desk/desk-context'
import { cn } from '@/lib/utils'

type Role = 'driver' | 'advisor'

// A key on the pad: raised when free, pressed in (and staying down) when chosen. Its lamp is lit when the agent is set
// up and signed in with its own tool; unlit when it still needs setting up.
const KEY =
  'relative flex min-h-[4.75rem] flex-col items-center justify-center gap-1 rounded-md px-1.5 py-2 text-center text-xs outline-none transition-shadow'

function Key({
  agent,
  group,
  checked,
  note,
  disabled,
  onPick,
}: {
  agent?: Agent
  group: string
  checked: boolean
  note: string
  disabled?: boolean
  onPick: () => void
}) {
  return (
    <Choice name={group} checked={checked} disabled={disabled} onChange={onPick} className={KEY}>
      {agent ? <Led state="live" className="absolute top-1.5 right-1.5 size-1.5" /> : null}
      <AgentMark tool={agent?.tool} size={24} />
      <span className="w-full truncate font-medium">{agent?.name ?? 'Nobody'}</span>
      <span className="w-full truncate text-xs text-muted-foreground">{note}</span>
    </Choice>
  )
}

/**
 * Who drives and who advises, as a keypad: pick the role on the rocker, press an agent's key. Below, in a well, the
 * models that agent's own tool offers and its effort. One driver changes files; the advisor only reads and suggests,
 * can be nobody, and is never the driver. Opened from the composer's agent key and the pane's people button.
 */
export function AgentKeypad({
  children,
  align = 'start',
  side,
}: {
  /** the trigger: a button */
  children: React.ReactNode
  align?: 'start' | 'end'
  side?: 'top' | 'bottom'
}) {
  const { agents, roles, setRole, tuneAgent, notify, openSheet } = useDesk()
  const [role, setRoleTab] = useState<Role>('driver')
  const chosen = role === 'driver' ? roles.driver : roles.advisor
  const tuned = agents.find((a) => a.name === chosen)
  const notSetUp = M4.agents.filter((a) => a.role === 'Set up' && !agents.some((x) => x.name === a.name))

  const pick = (name: string | null) => {
    if (name === chosen) return
    setRole(role, name)
    notify(
      role === 'driver'
        ? `${name} drives from the next checkpoint. The run so far stays in the log.`
        : name
          ? `${name} advises: it reads the work and suggests, and can’t change files.`
          : 'No advisor now.',
    )
  }
  const noteOf = (a: Agent) => (a.name === roles.driver ? 'driver' : a.name === roles.advisor ? 'advisor' : 'ready')

  return (
    <Popover>
      <PopoverTrigger asChild>{children}</PopoverTrigger>
      <PopoverContent align={align} side={side} className="w-80 space-y-3 p-3" aria-label="Driver and advisor">
        <ToggleGroup
          type="single"
          value={role}
          onValueChange={(v) => v && setRoleTab(v as Role)}
          aria-label="Choosing the"
          className="grid w-full grid-cols-2"
        >
          <ToggleGroupItem value="driver" className="justify-center px-2 text-xs">
            Driver · changes files
          </ToggleGroupItem>
          <ToggleGroupItem value="advisor" className="justify-center px-2 text-xs">
            Advisor · reads
          </ToggleGroupItem>
        </ToggleGroup>

        <fieldset className="grid grid-cols-3 gap-2">
          <legend className="sr-only">{role === 'driver' ? 'Driver' : 'Advisor'}</legend>
          {agents.map((a) => (
            <Key
              key={a.name}
              agent={a}
              group={role}
              checked={a.name === chosen}
              note={role === 'advisor' && a.name === roles.driver ? 'driving' : noteOf(a)}
              disabled={role === 'advisor' && a.name === roles.driver}
              onPick={() => pick(a.name)}
            />
          ))}
          {role === 'advisor' ? (
            <Key group={role} checked={!roles.advisor} note="no advisor" onPick={() => pick(null)} />
          ) : null}
          {notSetUp.map((a) => (
            <button
              key={a.name}
              type="button"
              onClick={() => openSheet('settings', 'agents')}
              className={cn(
                KEY,
                'border border-dashed border-input text-muted-foreground hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50',
              )}
            >
              <Led state="off" className="absolute top-1.5 right-1.5 size-1.5" />
              <span className="grid size-6 place-items-center rounded-full border border-dashed border-input">
                <ProviderIcon tool={a.name} size={12} />
              </span>
              {/* two lines at most, so a long name like "Any ACP agent" reads whole instead of cutting off */}
              <span className="line-clamp-2 w-full leading-tight font-medium text-balance break-words text-foreground">
                {a.name}
              </span>
              <span className="text-xs">set up…</span>
            </button>
          ))}
        </fieldset>

        {tuned ? (
          <Well className="space-y-2 rounded-md p-2">
            {tuned.models?.length ? (
              <fieldset className="space-y-0.5">
                <legend className="tracking-label px-1.5 pb-0.5 font-mono text-label text-muted-foreground">
                  <span className="inline-flex items-center gap-1.5">
                    MODEL · <ProviderIcon tool={tuned.tool} size={11} /> {tuned.tool}
                  </span>
                </legend>
                {tuned.models.map((m) => (
                  <Choice
                    key={m}
                    look="row"
                    name={`model-${tuned.name}`}
                    checked={m === tuned.model}
                    onChange={() => {
                      tuneAgent(tuned.name, { model: m })
                      notify(`${tuned.name} uses ${m} from the next checkpoint.`)
                    }}
                    className="flex w-full items-center gap-2 text-ui"
                  >
                    <Led state={m === tuned.model ? 'live' : 'off'} className="size-1.5" />
                    <ModelIcon model={m} size={14} />
                    {m}
                  </Choice>
                ))}
              </fieldset>
            ) : (
              <p className="px-1.5 py-1 text-xs text-muted-foreground">{tuned.name}’s model is set in its own tool.</p>
            )}
            {tuned.models?.length ? (
              <div className="flex items-center justify-between gap-2 px-1.5 pt-2">
                <span id="effort-label" className="tracking-label font-mono text-label text-muted-foreground">
                  EFFORT
                </span>
                <ToggleGroup
                  type="single"
                  value={tuned.effort ?? 'normal'}
                  aria-labelledby="effort-label"
                  onValueChange={(v) => {
                    if (!v || v === tuned.effort) return
                    tuneAgent(tuned.name, { effort: v as 'normal' | 'high' })
                    notify(`${tuned.name} works at ${v} effort from the next checkpoint.`)
                  }}
                >
                  <ToggleGroupItem value="normal" className="h-6 px-2.5 text-xs">
                    Normal
                  </ToggleGroupItem>
                  <ToggleGroupItem value="high" className="h-6 px-2.5 text-xs">
                    High
                  </ToggleGroupItem>
                </ToggleGroup>
              </div>
            ) : null}
          </Well>
        ) : null}

        <div className="flex items-center justify-between gap-2">
          <p className="text-xs text-muted-foreground">Each signs in with its own tool.</p>
          <Button size="sm" variant="ghost" onClick={() => openSheet('settings', 'agents')}>
            Add an agent…
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  )
}
