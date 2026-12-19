import { useSyncExternalStore } from 'react'

// An agent's character: a small machine built from instrument parts. Four bodies, three kinds of eyes, four tops and
// five colours make 240 characters. Every agent has one from the start (picked from its name, the same every time);
// anyone can change it in Settings › Coding agents. With the engine it's the agent profile's `character`.

export const BODIES = ['capsule', 'key', 'lens', 'hex'] as const
export const EYES = ['dots', 'one', 'visor'] as const
export const TOPS = ['antenna', 'ears', 'fin', 'none'] as const
// No amber, orange or yellow, so a character never reads as "needs you".
export const COLOURS = ['#2E3A46', '#3F7C85', '#B4BCC8', '#9DB4C0', '#8E7A9E'] as const

export const PART_NAMES: Record<string, string> = {
  capsule: 'Capsule',
  key: 'Key',
  lens: 'Lens',
  hex: 'Hex',
  dots: 'Two eyes',
  one: 'One eye',
  visor: 'Visor',
  antenna: 'Antenna',
  ears: 'Ears',
  fin: 'Fin',
  none: 'Nothing',
}
export const COLOUR_NAMES = ['Slate', 'Teal', 'Silver', 'Mist', 'Lilac'] as const

export interface Character {
  body: (typeof BODIES)[number]
  eyes: (typeof EYES)[number]
  top: (typeof TOPS)[number]
  colour: number
}

/** A stable number from a name (FNV-1a), so the same name always gets the same character. */
export function hashOf(name: string) {
  let h = 0x811c9dc5
  for (let i = 0; i < name.length; i++) h = Math.imul(h ^ name.charCodeAt(i), 0x01000193)
  return h >>> 0
}

export function characterFrom(name: string): Character {
  const h = hashOf(name)
  return {
    body: BODIES[h % 4],
    eyes: EYES[(h >>> 2) % 3],
    top: TOPS[(h >>> 4) % 4],
    colour: (h >>> 6) % COLOURS.length,
  }
}

const isCharacter = (c: unknown): c is Character => {
  const x = c as Character
  return (
    !!x &&
    (BODIES as readonly string[]).includes(x.body) &&
    (EYES as readonly string[]).includes(x.eyes) &&
    (TOPS as readonly string[]).includes(x.top) &&
    Number.isInteger(x.colour) &&
    x.colour >= 0 &&
    x.colour < COLOURS.length
  )
}

// Characters chosen on this device (demo; the engine keeps them on the agent profile), and the defaults the data
// brings (a known agent's own character).
const KEY = 'avel.ade.characters'
let defaults: Record<string, Character> = {}
const listeners = new Set<() => void>()

function readSaved(): Record<string, Character> {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, unknown>
    return Object.fromEntries(Object.entries(raw).filter(([, c]) => isCharacter(c))) as Record<string, Character>
  } catch {
    return {}
  }
}
let saved = readSaved()

export function setCharacterDefaults(map: Record<string, Character>) {
  defaults = map
}

export function characterOf(name: string): Character {
  return saved[name] ?? defaults[name] ?? characterFrom(name)
}

/** Save a character for an agent; `undefined` goes back to its default. */
export function setCharacter(name: string, character: Character | undefined) {
  const next = { ...saved }
  if (character) next[name] = character
  else delete next[name]
  saved = next
  try {
    localStorage.setItem(KEY, JSON.stringify(next))
  } catch {
    // storage can be off; the choice still holds for this session
  }
  listeners.forEach((l) => l())
}

export function useCharacter(name: string | undefined): Character | undefined {
  const all = useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => saved,
  )
  return name ? (all[name] ?? defaults[name] ?? characterFrom(name)) : undefined
}

/** Whether someone chose this agent's character here (so it can go back to its default). */
export const isChosen = (name: string) => name in saved

/** Read the choices again from storage (for tests, and after another window changed them). */
export function reloadCharacters() {
  saved = readSaved()
  listeners.forEach((l) => l())
}
