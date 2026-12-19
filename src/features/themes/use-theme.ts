import { useEffect, useState } from 'react'

import { apply, resolve, type ThemeChoice } from './themes'

const KEY = 'avel.ade.theme'

// Browser storage can be missing or throw (private windows, some embeds): fall back to the system.
const read = (): ThemeChoice => {
  try {
    return localStorage.getItem(KEY) ?? 'system'
  } catch {
    return 'system'
  }
}

/** The chosen theme, applied to <html>, remembered on this device, and following the system when it says so. */
export function useTheme() {
  const [choice, setChoice] = useState<ThemeChoice>(read)

  useEffect(() => {
    const query = matchMedia('(prefers-color-scheme: dark)')
    const sync = () => apply(resolve(choice, query.matches))
    sync()
    try {
      localStorage.setItem(KEY, choice)
    } catch {
      /* not remembered: fine */
    }
    if (choice !== 'system') return
    query.addEventListener('change', sync)
    return () => query.removeEventListener('change', sync)
  }, [choice])

  return [choice, setChoice] as const
}
