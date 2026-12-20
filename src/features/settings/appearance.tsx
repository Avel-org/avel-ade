import { useState } from 'react'

import { AgentAvatar } from '@/components/brand/avatar'
import { Lcd, LedRow } from '@/components/instruments'
import { AvelA, LedRing } from '@/components/presence'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { Well } from '@/components/ui/well'
import type { GlassSettings } from '@/features/glass/glass'
import { GlassControls } from '@/features/glass/glass-controls'
import type { GlassLook, GlassTools } from '@/features/glass/use-glass'
import { THEMES, type ThemeChoice } from '@/features/themes/themes'
import { type Motion, MOTIONS, readMotion, setMotion, useMotion } from '@/lib/motion'

import { Group, Row } from './parts'

/**
 * The test panel: real controls drawn in the theme you picked (a key, a pressed key, a field with focus, the lamps,
 * the LCD and the presence), so you can see that the signals keep their meaning in every theme.
 */
function TestPanel() {
  return (
    <Well as="section" aria-labelledby="test-h" className="space-y-3 p-3">
      <h3 id="test-h" className="tracking-label font-mono text-label text-muted-foreground">
        TEST PANEL
      </h3>
      <div className="flex flex-wrap items-center gap-2">
        <Button tabIndex={-1}>Key</Button>
        <Button tabIndex={-1} className="shadow-pressed">
          Pressed
        </Button>
        <Button tabIndex={-1} variant="primary">
          Hand back
        </Button>
        <span className="flex h-8 min-w-0 flex-1 items-center rounded-md bg-background px-2.5 text-muted-foreground shadow-inset ring-[3px] ring-ring/50">
          A field with focus
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
        <LedRow
          items={[
            { label: 'PASS', state: 'ok', title: 'green: a pass' },
            { label: 'FAIL', state: 'bad', title: 'red: a fail' },
            { label: 'YOU', state: 'needs', title: 'the accent: something needs you' },
            { label: 'OFF', state: 'off', title: 'not run' },
          ]}
        />
        <Lcd>3/3 · 12:04</Lcd>
        <span className="ml-auto flex items-center gap-3">
          <LedRing state="needs" size={30}>
            <AgentAvatar name="Iyo" size={18} />
          </LedRing>
          <AvelA state="done" size={44} />
        </span>
      </div>
    </Well>
  )
}

/** Settings › Appearance: the theme with its test panel, how much moves, and the background (solid or an image). */
export function Appearance({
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
  const [motion, setChoice] = useState<Motion>(readMotion)
  const effective = useMotion()
  const hint = MOTIONS.find((m) => m.id === motion)?.hint
  return (
    <div className="space-y-6">
      <Group>
        <Row
          label="Theme"
          labelId="theme-label"
          hint="Signals keep their meaning in every theme: amber needs you, green a pass, red a fail."
        >
          <Select value={theme} onValueChange={onTheme}>
            <SelectTrigger aria-labelledby="theme-label" className="w-48">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="system">System</SelectItem>
              {THEMES.map((t) => (
                <SelectItem key={t.id} value={t.id}>
                  {t.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Row>
        <div className="p-3">
          <TestPanel />
        </div>
      </Group>

      <Group>
        <Row
          label="Motion"
          labelId="motion-label"
          hint={
            <span aria-live="polite">
              {effective === 'still' && motion !== 'still'
                ? 'Your system asks for less motion, so nothing moves.'
                : hint}
            </span>
          }
        >
          <ToggleGroup
            type="single"
            aria-labelledby="motion-label"
            value={motion}
            onValueChange={(v) => {
              if (!v) return
              setChoice(v as Motion)
              setMotion(v as Motion)
            }}
          >
            {MOTIONS.map((m) => (
              <ToggleGroupItem key={m.id} value={m.id}>
                {m.label}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </Row>
      </Group>

      <GlassControls glass={glass} onGlass={onGlass} look={glassLook} tools={glassTools} onTheme={onTheme} />
    </div>
  )
}
