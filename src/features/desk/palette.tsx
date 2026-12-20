import { useNavigate } from '@tanstack/react-router'
import {
  Check,
  FlaskConical,
  Home,
  Keyboard,
  LogOut,
  File,
  Lock,
  Bot,
  BotMessageSquare,
  Users,
  SquareTerminal,
  FolderTree,
  Palette as PaletteIcon,
  Play,
  Maximize2,
  Send,
  Settings,
} from 'lucide-react'
import { useEffect } from 'react'

import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from '@/components/ui/command'
import { FILES } from '@/demo/files'
import { MODES, type Mode } from '@/demo/m4'
import { DESK_STATES } from '@/demo/states'
import { setSignedIn } from '@/features/start/device'
import { THEMES, type ThemeChoice } from '@/features/themes/themes'

import { useDesk } from './desk-context'

const MODE_ICON = { pair: Users, agent: Bot } satisfies Record<Mode, unknown>

/**
 * Ctrl+K: every command on the desk. Ctrl+P: go to a file. Each command does exactly what its button does. The
 * palette shows only the commands, with their icons: no group headings, shortcut chips or placeholder text. The
 * keys are listed in Settings › Shortcuts.
 */
export function Palette({
  theme,
  onToggle,
  onTheme,
  onGlass,
}: {
  /** the theme in use, ticked in the list */
  theme: ThemeChoice
  onToggle: (part: 'workspace' | 'output' | 'agent') => void
  onTheme: (t: ThemeChoice) => void
  onGlass: () => void
}) {
  const desk = useDesk()
  const { palette, openPalette } = desk
  const navigate = useNavigate()

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey) return
      const kind = e.key === 'k' ? 'commands' : e.key === 'p' ? 'files' : null
      if (!kind) return
      e.preventDefault()
      e.stopPropagation()
      openPalette(kind)
    }
    window.addEventListener('keydown', onKey, true) // capture: before Monaco sees the keys
    return () => window.removeEventListener('keydown', onKey, true)
  }, [openPalette])

  const run = (fn: () => void) => () => {
    openPalette(null)
    fn()
  }

  const files = palette === 'files'
  return (
    <CommandDialog
      open={palette !== null}
      onOpenChange={(o) => !o && openPalette(null)}
      title={files ? 'Go to file' : 'Commands'}
      description={files ? 'Type a file name' : 'Type a command'}
    >
      <Command loop label={files ? 'Go to file' : 'Command'}>
        {/* No visible words beyond the commands themselves: the input (through the label above) and the empty
            result are named for screen readers only. */}
        <CommandInput />
        <CommandList>
          <CommandEmpty className="sr-only">Nothing matches.</CommandEmpty>
          {files ? (
            <CommandGroup>
              {FILES.map((f) => (
                <CommandItem key={f.path} value={f.path} onSelect={run(() => desk.openFile(f.path))}>
                  {f.locked ? <Lock /> : <File />}
                  <span className="font-mono text-ui">{f.path}</span>
                </CommandItem>
              ))}
            </CommandGroup>
          ) : (
            <>
              <CommandGroup>
                {MODES.map((m) => {
                  const Icon = MODE_ICON[m.id]
                  return (
                    <CommandItem key={m.id} value={'mode ' + m.label} onSelect={run(() => desk.setMode(m.id))}>
                      <Icon />
                      {m.label}
                      {desk.mode === m.id ? <Check aria-label="current" className="ml-auto" /> : null}
                    </CommandItem>
                  )
                })}
              </CommandGroup>
              <CommandSeparator />
              <CommandGroup>
                {desk.mode === 'pair' && desk.sugg === 'open' ? (
                  <CommandItem value="accept iyo's suggestion" onSelect={run(() => desk.setSugg('accepted'))}>
                    <Check /> Accept Iyo’s suggestion
                  </CommandItem>
                ) : null}
                <CommandItem value="run pre-flight" onSelect={run(desk.runPreflight)}>
                  <Play /> Run pre-flight
                </CommandItem>
                <CommandItem value="hand back" onSelect={run(() => desk.openSheet('handback'))}>
                  <Send /> Hand back…
                </CommandItem>
                <CommandItem value="go to file" onSelect={() => openPalette('files')}>
                  <File /> Go to file…
                </CommandItem>
              </CommandGroup>
              <CommandSeparator />
              <CommandGroup>
                <CommandItem value="toggle workspace" onSelect={run(() => onToggle('workspace'))}>
                  <FolderTree /> Workspace
                </CommandItem>
                <CommandItem value="toggle output panel" onSelect={run(() => onToggle('output'))}>
                  <SquareTerminal /> Output panel
                </CommandItem>
                <CommandItem value="toggle agent stream" onSelect={run(() => onToggle('agent'))}>
                  <BotMessageSquare /> Agent
                </CommandItem>
                <CommandItem value="only the code focus" onSelect={run(desk.toggleFocus)}>
                  <Maximize2 /> Only the code
                </CommandItem>
                <CommandItem value="background image on off" onSelect={run(onGlass)}>
                  <PaletteIcon /> Background image on or off
                </CommandItem>
                <CommandItem value="settings" onSelect={run(() => desk.openSheet('settings', 'appearance'))}>
                  <Settings /> Settings…
                </CommandItem>
                {/* The shortcuts live in Settings now that the palette shows no key chips. */}
                <CommandItem
                  value="keyboard shortcuts keys"
                  onSelect={run(() => desk.openSheet('settings', 'shortcuts'))}
                >
                  <Keyboard /> Keyboard shortcuts…
                </CommandItem>
              </CommandGroup>
              <CommandSeparator />
              <CommandGroup>
                <CommandItem value="missions home" onSelect={run(() => navigate({ to: '/' }))}>
                  <Home /> Missions
                </CommandItem>
                <CommandItem
                  value="sign out"
                  onSelect={run(() => {
                    setSignedIn(false)
                    void navigate({ to: '/sign-in' })
                  })}
                >
                  <LogOut /> Sign out
                </CommandItem>
              </CommandGroup>
              <CommandSeparator />
              <CommandGroup>
                {DESK_STATES.map((st) => (
                  <CommandItem key={st.id} value={'state ' + st.label} onSelect={run(() => desk.setDemo(st.id))}>
                    <FlaskConical /> {st.label}
                    {desk.demo === st.id ? <Check aria-label="current" className="ml-auto" /> : null}
                  </CommandItem>
                ))}
                {desk.demo ? (
                  <CommandItem value="state normal desk" onSelect={run(() => desk.setDemo(undefined))}>
                    <FlaskConical /> Back to the normal desk
                  </CommandItem>
                ) : null}
              </CommandGroup>
              <CommandSeparator />
              <CommandGroup>
                {THEMES.map((t) => (
                  <CommandItem key={t.id} value={'theme ' + t.name} onSelect={run(() => onTheme(t.id))}>
                    {/* The theme itself, as a chip: its page with its ink. */}
                    <span
                      aria-hidden="true"
                      className="grid size-4 shrink-0 place-items-center rounded-full shadow-key"
                      style={{ background: t.bg }}
                    >
                      <span className="size-1.5 rounded-full" style={{ background: t.ink }} />
                    </span>
                    {t.name}
                    {theme === t.id ? <Check aria-label="current" className="ml-auto" /> : null}
                  </CommandItem>
                ))}
              </CommandGroup>
            </>
          )}
        </CommandList>
      </Command>
    </CommandDialog>
  )
}
