import { clsx, type ClassValue } from 'clsx'
import { extendTailwindMerge } from 'tailwind-merge'

// Our type scale adds two sizes (app.css). Without this, tailwind-merge reads `text-label` and `text-ui` as colours:
// a `text-ui` in a className would wipe the component's `text-foreground`, and keep a size it should replace.
const twMerge = extendTailwindMerge({
  extend: { classGroups: { 'font-size': [{ text: ['label', 'ui'] }] } },
})

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}
