import { Monitor } from 'lucide-react'

import { Slider } from '@/components/ui/slider'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { Group, Row } from '@/features/settings/parts'
import { BASE, type GlassSettings, type Wallpaper, WALLPAPERS, wallpaperFile } from './glass'
import { glassBlocked, type GlassLook, inDesktopApp } from './use-glass'

/**
 * Glass settings, in Settings › Appearance: solid, glass or frost and, once the panels are glass, the wallpaper, dim
 * and blur, and what the panels had to do to stay readable. Solid shows only the choice: nothing below it applies.
 */
export function GlassControls({
  glass,
  onGlass,
  look,
}: {
  glass: GlassSettings
  onGlass: (patch: Partial<GlassSettings>) => void
  look: GlassLook
}) {
  const blocked = glassBlocked()
  const raised = (['clear', 'frost'] as const).filter((s) => look.alpha[s] > BASE[s])
  const names = { clear: 'side panels and bars', frost: 'the editor' }
  const showGlass = glass.on && !blocked
  return (
    <Group>
      <Row
        label="Panels"
        labelId="surface-label"
        hint={
          blocked
            ? 'Your system asks for less transparency, so the panels stay solid.'
            : 'Solid, or glass over a wallpaper. Frost is glass that’s easier to read.'
        }
      >
        <ToggleGroup
          type="single"
          aria-labelledby="surface-label"
          value={!glass.on ? 'solid' : glass.frost ? 'frost' : 'glass'}
          onValueChange={(v) => v && onGlass({ on: v !== 'solid', frost: v === 'frost' })}
        >
          <ToggleGroupItem value="solid">Solid</ToggleGroupItem>
          <ToggleGroupItem value="glass">Glass</ToggleGroupItem>
          <ToggleGroupItem value="frost">Frost</ToggleGroupItem>
        </ToggleGroup>
      </Row>

      {showGlass ? (
        <>
          <div className="space-y-2 px-4 py-3">
            <p id="wp-label" className="font-medium">
              Wallpaper
            </p>
            <ToggleGroup
              type="single"
              value={glass.wallpaper}
              onValueChange={(v) => v && onGlass({ wallpaper: v as Wallpaper, on: true })}
              aria-labelledby="wp-label"
              className="grid w-full grid-cols-5 gap-1.5 p-1.5"
            >
              {WALLPAPERS.map((w) => {
                const off = w.id === 'system' && !inDesktopApp()
                return (
                  <ToggleGroupItem
                    key={w.id}
                    value={w.id}
                    disabled={off}
                    title={off ? 'In the desktop app on Windows 11' : undefined}
                    className="h-auto flex-col items-stretch gap-1.5 p-1.5 text-xs"
                  >
                    {w.id === 'system' ? (
                      <span className="grid aspect-[16/10] place-items-center rounded bg-background shadow-inset">
                        <Monitor aria-hidden="true" className="size-4" />
                      </span>
                    ) : (
                      // Day art on light themes, night art on dark ones, as behind the panels. The hidden one
                      // isn't fetched (lazy images load only when shown).
                      [false, true].map((night) => (
                        <img
                          key={String(night)}
                          src={wallpaperFile(w.id, night)}
                          alt=""
                          loading="lazy"
                          className={
                            'aspect-[16/10] w-full rounded object-cover shadow-inset ' +
                            (night ? 'hidden dark:block' : 'dark:hidden')
                          }
                        />
                      ))
                    )}
                    <span className="truncate text-center">{w.name}</span>
                  </ToggleGroupItem>
                )
              })}
            </ToggleGroup>
          </div>

          {(
            [
              ['dim', 'Wallpaper dim', 0, 60, 5, glass.dim, '%'],
              ['blur', 'Blur', 0, 40, 2, glass.blur ?? 14, ' px'],
            ] as const
          ).map(([key, label, min, max, step, value, unit]) => (
            <Row key={key} label={label} labelId={`${key}-label`}>
              <Slider
                aria-labelledby={`${key}-label`}
                min={min}
                max={max}
                step={step}
                value={[value]}
                onValueChange={([v]) => onGlass({ [key]: v })}
                disabled={glass.wallpaper === 'system'}
                className="w-48"
              />
              <span className="w-12 text-right font-mono text-xs tabular-nums">
                {value}
                {unit}
              </span>
            </Row>
          ))}

          <p className="px-4 py-3 text-xs leading-5 text-muted-foreground">
            {[
              look.met
                ? 'Text reads at 7:1 and secondary text at 5:1 or better, anywhere on this wallpaper.'
                : `At this dim, some secondary text can fall below 5:1 even on the most solid glass.${look.minDim !== null ? ` Dim to ${look.minDim}% or more for full contrast.` : ''}`,
              look.tone ? `Wallpaper highlights softened (step ${look.tone} of 4).` : '',
              raised.length
                ? `Made more solid: ${raised.map((s) => `${names[s]} ${Math.round(look.alpha[s] * 100)}%`).join(', ')}.`
                : 'Every panel stays at its clearest.',
              'Hold the eye button to peek at the whole wallpaper.',
            ]
              .filter(Boolean)
              .join(' ')}
          </p>
        </>
      ) : null}
    </Group>
  )
}
