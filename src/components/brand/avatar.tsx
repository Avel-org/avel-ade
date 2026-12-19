import { cn } from '@/lib/utils'

import { AgentCharacter, type Mood } from './agent-character'
import { type Character, useCharacter } from './character'
import { ProviderIcon } from './provider-icon'

// Agents are characters (agent-character.tsx): a small machine per agent, the same every time, changeable in Settings.
// People keep their initials, so the two never get confused.
export function AgentAvatar({
  name,
  size = 22,
  online,
  tool,
  mood,
  hop,
  character,
}: {
  name?: string
  size?: number
  online?: boolean
  /** the tool it runs in: its mark sits on the avatar's corner, so a persona always shows its tool */
  tool?: string
  /** the agent's state, shown in its face and lamp; leave out where it's just a name */
  mood?: Mood
  /** a new value makes it hop once: it was just asked to do something */
  hop?: number
  /** draw this character instead of the agent's own (the builder's previews) */
  character?: Character
}) {
  const own = useCharacter(name)
  const c = character ?? own
  if (!name || !c)
    return (
      <span
        aria-hidden="true"
        className="inline-block shrink-0 rounded-full border border-dashed border-input"
        style={{ width: size, height: size }}
      />
    )
  return (
    <span aria-hidden="true" className="relative inline-block shrink-0" style={{ width: size, height: size }}>
      <AgentCharacter name={name} character={c} size={size} mood={mood} hop={hop} />
      {tool && size >= 20 ? (
        <span className="absolute -right-1 -bottom-1 grid place-items-center rounded-full bg-key p-px shadow-key">
          <ProviderIcon tool={tool} size={Math.max(9, Math.round(size * 0.42))} className="rounded-[3px]" />
        </span>
      ) : null}
      {online ? (
        <span className="absolute -right-0.5 -bottom-0.5 size-2.5 rounded-full bg-ok ring-2 ring-card" />
      ) : null}
    </span>
  )
}

export function PersonAvatar({ initials, className }: { initials: string; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        // pt-0.5: Geist's capitals sit about 1px high in a circle; this centres their ink (measured).
        'inline-grid size-8 shrink-0 place-items-center rounded-full bg-well pt-0.5 text-xs font-semibold shadow-inset',
        className,
      )}
    >
      {initials}
    </span>
  )
}
