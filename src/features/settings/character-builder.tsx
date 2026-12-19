import { RotateCcw, Shuffle } from 'lucide-react'
import { useState } from 'react'

import type { Mood } from '@/components/brand/agent-character'
import { AgentAvatar } from '@/components/brand/avatar'
import {
  BODIES,
  type Character,
  COLOUR_NAMES,
  COLOURS,
  EYES,
  isChosen,
  PART_NAMES,
  setCharacter,
  TOPS,
  useCharacter,
} from '@/components/brand/character'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { Well } from '@/components/ui/well'

const MOODS: { id: Mood | 'asked'; label: string }[] = [
  { id: 'idle', label: 'Idle' },
  { id: 'asked', label: 'Asked' },
  { id: 'working', label: 'Working' },
  { id: 'needs', label: 'Needs you' },
  { id: 'done', label: 'Done' },
  { id: 'paused', label: 'Paused' },
]

const pick = <T,>(xs: readonly T[]) => xs[Math.floor(Math.random() * xs.length)]

/**
 * Settings › Coding agents: the agent's avatar opens its character. Each choice shows the character with that part, so
 * you pick by looking; it's saved as you go, and Reset goes back to the one it came with.
 */
export function CharacterBuilder({ name, tool }: { name: string; tool?: string }) {
  const c = useCharacter(name)
  const [mood, setMood] = useState<Mood | 'asked'>('idle')
  const [hop, setHop] = useState<number>()
  if (!c) return null
  const change = (patch: Partial<Character>) => setCharacter(name, { ...c, ...patch })

  const parts = [
    ['Body', 'body', BODIES],
    ['Eyes', 'eyes', EYES],
    ['Top', 'top', TOPS],
  ] as const

  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={`Change ${name}’s character`}
          title={`Change ${name}’s character`}
          className="shrink-0 rounded-full outline-none hover:ring-2 hover:ring-line-row focus-visible:ring-[3px] focus-visible:ring-ring/50"
        >
          <AgentAvatar name={name} size={28} tool={tool} />
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-[22rem] space-y-4 p-4" aria-label={`${name}’s character`}>
        <div className="flex items-center gap-4">
          <Well className="grid size-20 shrink-0 place-items-center rounded-xl">
            <AgentAvatar name={name} size={60} mood={mood === 'asked' ? 'idle' : mood} hop={hop} />
          </Well>
          <div className="min-w-0 flex-1 space-y-1.5">
            <p className="font-medium">{name}</p>
            <p id={`mood-${name}`} className="text-xs text-muted-foreground">
              Try a mood
            </p>
            <ToggleGroup
              type="single"
              aria-labelledby={`mood-${name}`}
              value={mood}
              onValueChange={(v) => {
                if (!v) return
                setMood(v as Mood | 'asked')
                if (v === 'asked') setHop((n) => (n ?? 0) + 1)
              }}
              className="grid w-full grid-cols-3 gap-0.5"
            >
              {MOODS.map((m) => (
                <ToggleGroupItem key={m.id} value={m.id} className="h-6 px-1.5 text-xs">
                  {m.label}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </div>
        </div>

        {parts.map(([label, key, options]) => (
          <div key={key} className="space-y-1.5">
            <p id={`${key}-${name}`} className="text-xs font-medium">
              {label}
            </p>
            <ToggleGroup
              type="single"
              aria-labelledby={`${key}-${name}`}
              value={c[key]}
              onValueChange={(v) => v && change({ [key]: v })}
              className="grid w-full grid-cols-4 gap-1 p-1"
            >
              {options.map((o) => (
                <ToggleGroupItem key={o} value={o} aria-label={PART_NAMES[o]} title={PART_NAMES[o]} className="h-11">
                  <AgentAvatar name={name} size={30} character={{ ...c, [key]: o }} />
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </div>
        ))}

        <div className="space-y-1.5">
          <p id={`colour-${name}`} className="text-xs font-medium">
            Colour
          </p>
          <ToggleGroup
            type="single"
            aria-labelledby={`colour-${name}`}
            value={String(c.colour)}
            onValueChange={(v) => v && change({ colour: Number(v) })}
            className="w-fit gap-1 p-1"
          >
            {COLOURS.map((hex, i) => (
              <ToggleGroupItem
                key={hex}
                value={String(i)}
                aria-label={COLOUR_NAMES[i]}
                title={COLOUR_NAMES[i]}
                className="size-8 px-0"
              >
                <span className="size-4 rounded-full shadow-key" style={{ background: hex }} />
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </div>

        <div className="flex justify-between border-t border-line-row pt-3">
          <Button
            size="sm"
            variant="ghost"
            onClick={() =>
              setCharacter(name, {
                body: pick(BODIES),
                eyes: pick(EYES),
                top: pick(TOPS),
                colour: Math.floor(Math.random() * COLOURS.length),
              })
            }
          >
            <Shuffle aria-hidden="true" /> Shuffle
          </Button>
          <Button size="sm" variant="ghost" disabled={!isChosen(name)} onClick={() => setCharacter(name, undefined)}>
            <RotateCcw aria-hidden="true" /> Reset
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  )
}
