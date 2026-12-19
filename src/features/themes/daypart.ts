import { useEffect } from 'react'

export type Daypart = 'dawn' | 'day' | 'dusk' | 'night'

/** The part of the day an hour (0–23, local time) falls in. */
export function daypart(hour: number): Daypart {
  if (hour >= 5 && hour < 9) return 'dawn'
  if (hour >= 9 && hour < 17) return 'day'
  if (hour >= 17 && hour < 20) return 'dusk'
  return 'night'
}

/** Puts the part of the day on <html> as data-daypart, so a theme can tint its sky to your clock. Read locally only. */
export function useDaypart() {
  useEffect(() => {
    const root = document.documentElement
    const set = () => {
      root.dataset.daypart = daypart(new Date().getHours())
    }
    set()
    const timer = setInterval(set, 5 * 60_000)
    return () => {
      clearInterval(timer)
      delete root.dataset.daypart
    }
  }, [])
}
