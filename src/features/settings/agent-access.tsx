import { FileLock2, Files, KeyRound, ServerOff, Wrench } from 'lucide-react'

import { Group, Row } from './parts'

// What a coding agent on this device can reach. The engine is the only thing here that talks to the factory: an agent
// gets no factory token and no Factory MCP, so everything it does passes through AVEL's log and its owned-files check.
const ACCESS = [
  {
    icon: KeyRound,
    title: 'Its own account',
    text: 'It signs in with its own tool. AVEL never sees or stores its keys.',
  },
  {
    icon: Files,
    title: 'The module’s owned files',
    text: 'Read and write, through AVEL. Files outside them only with your yes, once, and only to read.',
  },
  {
    icon: FileLock2,
    title: 'Protected files',
    text: 'The tests and their setup: read only, for everyone on this device.',
  },
  {
    icon: Wrench,
    title: 'AVEL’s tools',
    text: 'Read the work order, the locked tests and the file lists; run pre-flight; ask you to decide. Each call is logged.',
  },
  {
    icon: ServerOff,
    title: 'Not the factory',
    text: 'AVEL holds the lease and talks to the factory for it. A lease-scoped call without AVEL’s fencing token is refused.',
  },
] as const

/** Settings › Coding agents: what any agent set up here can and can't reach. */
export function AgentAccess() {
  return (
    <Group title="What agents can reach" list>
      {ACCESS.map((a) => (
        <Row
          as="li"
          key={a.title}
          className="items-start py-3"
          lead={<a.icon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-muted-foreground" />}
          label={<span className="text-ui">{a.title}</span>}
          hint={a.text}
        />
      ))}
    </Group>
  )
}
