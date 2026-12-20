import { ImagePlus, Monitor, Wand2 } from 'lucide-react'
import { useState } from 'react'

import { Button } from '@/components/ui/button'
import { FileButton } from '@/components/ui/file-button'
import { Slider } from '@/components/ui/slider'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { Group, Row } from '@/features/settings/parts'
import type { ThemeChoice } from '@/features/themes/themes'
import { type GlassSettings, STRENGTH_STEPS, type Wallpaper, WALLPAPERS, wallpaperFile } from './glass'
import { glassBlocked, type GlassLook, type GlassTools, inDesktopApp } from './use-glass'

/**
 * Settings › Appearance › Background: Solid, or an image under the whole window. With an image: which one (or your
 * own), how strongly it shows (never past what the theme's text allows), and Fit the theme. Solid shows only the
 * choice: nothing below it applies.
 */
export function GlassControls({
  glass,
  onGlass,
  look,
  tools,
  onTheme,
}: {
  glass: GlassSettings
  onGlass: (patch: Partial<GlassSettings>) => void
  look: GlassLook
  tools: GlassTools
  onTheme: (t: ThemeChoice) => void
}) {
  const blocked = glassBlocked()
  const [said, setSaid] = useState('')
  const showImage = glass.on && !blocked
  const tiles: { id: Wallpaper; name: string }[] = [
    ...WALLPAPERS,
    ...(tools.ownUrl ? [{ id: 'own' as const, name: 'Your image' }] : []),
  ]
  const strength = Math.min(glass.strength, look.maxStrength)
  const capped = look.maxStrength < STRENGTH_STEPS.at(-1)!

  const pick = async (file: File) => {
    setSaid('Measuring your image…')
    try {
      await tools.pickImage(file)
      setSaid('Your image is the background.')
    } catch (e) {
      setSaid(e instanceof Error ? e.message : 'The image could not be read.')
    }
  }
  const fit = () => {
    const t = tools.fit()
    if (!t) return setSaid('No theme keeps its text readable over this image. Solid is the clearer choice.')
    onTheme(t.id)
    setSaid(`Theme set to ${t.name}.`)
  }

  return (
    <Group>
      <Row
        label="Background"
        labelId="background-label"
        hint={
          blocked
            ? 'Your system asks for less transparency, so the background stays solid.'
            : 'Solid, or an image under the whole window. Text stays readable either way.'
        }
      >
        <ToggleGroup
          type="single"
          aria-labelledby="background-label"
          value={glass.on ? 'image' : 'solid'}
          onValueChange={(v) => v && onGlass({ on: v === 'image' })}
          disabled={blocked}
        >
          <ToggleGroupItem value="solid">Solid</ToggleGroupItem>
          <ToggleGroupItem value="image">Image</ToggleGroupItem>
        </ToggleGroup>
      </Row>

      {showImage ? (
        <>
          <div className="space-y-2 px-4 py-3">
            <p id="wp-label" className="font-medium">
              Image
            </p>
            <ToggleGroup
              type="single"
              value={glass.wallpaper}
              onValueChange={(v) => v && onGlass({ wallpaper: v as Wallpaper, on: true })}
              aria-labelledby="wp-label"
              className="grid w-full grid-cols-3 gap-1.5 p-1.5 sm:grid-cols-6"
            >
              {tiles.map((w) => {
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
                    ) : w.id === 'own' ? (
                      <img
                        src={tools.ownUrl!}
                        alt=""
                        className="aspect-[16/10] w-full rounded object-cover shadow-inset"
                      />
                    ) : (
                      // Day art on light themes, night art on dark ones, as behind the window. The hidden one isn't
                      // fetched (lazy images load only when shown).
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
                    <span className="text-center text-balance whitespace-normal">{w.name}</span>
                  </ToggleGroupItem>
                )
              })}
            </ToggleGroup>
            <div className="flex flex-wrap gap-2 pt-1">
              <FileButton size="sm" accept="image/*" onFile={pick}>
                <ImagePlus />
                Use your own image…
              </FileButton>
              <Button size="sm" onClick={fit} disabled={look.measuring}>
                <Wand2 />
                Fit the theme
              </Button>
            </div>
          </div>

          <Row
            label="Image strength"
            labelId="strength-label"
            hint={
              look.measuring
                ? 'Measuring your image…'
                : capped
                  ? `Kept to ${look.maxStrength}% so text stays readable in this theme.`
                  : 'How much of the image shows through.'
            }
          >
            <Slider
              aria-labelledby="strength-label"
              min={STRENGTH_STEPS[0]}
              max={Math.max(STRENGTH_STEPS[0], look.maxStrength)}
              step={STRENGTH_STEPS[1] - STRENGTH_STEPS[0]}
              value={[Math.max(STRENGTH_STEPS[0], strength)]}
              onValueChange={([v]) => onGlass({ strength: v })}
              disabled={glass.wallpaper === 'system' || look.measuring || look.maxStrength < STRENGTH_STEPS[0]}
              className="w-48"
            />
            <span className="w-12 text-right font-mono text-xs tabular-nums">{strength}%</span>
          </Row>

          {!look.met ? (
            <p className="px-4 py-3 text-xs leading-5 text-muted-foreground">
              Over this image, some text in this theme stays under 4.5:1 even at the strongest overlay. Try Fit the
              theme, another image, or Solid.
            </p>
          ) : null}
          <p className="px-4 py-3 text-xs leading-5 text-muted-foreground">
            Hold the eye button in the status bar to see the whole image.
          </p>
        </>
      ) : null}
      <output aria-live="polite" className="sr-only">
        {said}
      </output>
    </Group>
  )
}
