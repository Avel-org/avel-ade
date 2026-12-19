import { useState } from 'react'

import { AgentAvatar } from '@/components/brand/avatar'
import { Led } from '@/components/instruments'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Field } from '@/components/ui/field'
import { AGENT_PRESETS, HARNESSES, type Harness } from '@/demo/start'

export interface NewAgent {
  name: string
  harness: Harness
  command: string
}

type Test = 'idle' | 'running' | 'ok'

/**
 * Adding a coding agent: a name, how AVEL talks to it, and the command that starts it. "Test it" starts the agent once
 * and asks it what it can do (demo: it always answers). The agent signs in with its own tool; AVEL never asks for keys.
 */
export function AddAgent({
  preset,
  onAdd,
  onCancel,
}: {
  /** the agent being set up, or "Any ACP agent" for a blank form */
  preset: string
  onAdd: (a: NewAgent) => void
  onCancel: () => void
}) {
  const start = AGENT_PRESETS[preset] ?? AGENT_PRESETS['Any ACP agent']
  const [name, setName] = useState(start.name)
  const [harness, setHarness] = useState<Harness>(start.harness)
  const [command, setCommand] = useState(start.command)
  const [test, setTest] = useState<Test>('idle')
  const ready = name.trim() && command.trim()
  const hint = HARNESSES.find((h) => h.id === harness)?.hint

  const runTest = () => {
    setTest('running')
    setTimeout(() => setTest('ok'), 700)
  }
  // Any edit means the last test no longer counts.
  const edit =
    <T,>(set: (v: T) => void) =>
    (v: T) => {
      set(v)
      setTest('idle')
    }

  return (
    <form
      aria-label="Add a coding agent"
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault()
        if (ready && test === 'ok') onAdd({ name: name.trim(), harness, command: command.trim() })
      }}
    >
      <h3 className="font-semibold">{preset === 'Any ACP agent' ? 'Add a coding agent' : `Set up ${preset}`}</h3>
      <Field id="agent-name" label="Name">
        {/* Its character comes with its name, and changes as you type; pick another in the list once it's added. */}
        <div className="flex items-center gap-3">
          <Input id="agent-name" value={name} onChange={(e) => edit(setName)(e.target.value)} placeholder="e.g. Ana" />
          <AgentAvatar name={name.trim() || undefined} size={36} />
        </div>
      </Field>
      <Field id="agent-harness" label="How AVEL talks to it" hint={hint}>
        <Select value={harness} onValueChange={(v) => edit(setHarness)(v as Harness)}>
          <SelectTrigger id="agent-harness" aria-describedby="agent-harness-hint" size="default" className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {HARNESSES.map((h) => (
              <SelectItem key={h.id} value={h.id}>
                {h.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>
      <Field
        id="agent-command"
        label="Command that starts it"
        hint="It runs in the module’s workspace, signed in with its own tool. AVEL never asks for its keys."
      >
        <Input
          id="agent-command"
          aria-describedby="agent-command-hint"
          value={command}
          onChange={(e) => edit(setCommand)(e.target.value)}
          placeholder="e.g. my-agent --acp"
          className="font-mono"
        />
      </Field>

      <p className="flex min-h-5 items-center gap-2 text-ui" aria-live="polite">
        {test === 'idle' ? (
          <span className="text-muted-foreground">Test it before adding it.</span>
        ) : (
          <>
            <Led state={test === 'ok' ? 'ok' : 'live'} className="size-2" />
            {test === 'running'
              ? 'Starting it…'
              : 'It answered in 1.2 s, and can read files, edit them and run commands.'}
          </>
        )}
      </p>

      <div className="flex items-center justify-end gap-2 border-t border-line-row pt-4">
        <Button type="button" variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="button" onClick={runTest} disabled={!ready || test === 'running'}>
          Test it
        </Button>
        <Button type="submit" variant="primary" disabled={!ready || test !== 'ok'}>
          Add
        </Button>
      </div>
    </form>
  )
}
