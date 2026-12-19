import { cleanup } from '@testing-library/react'
import { afterEach } from 'vitest'

import { reloadCharacters } from '@/components/brand/character'

// Tests marked `@vitest-environment node` have no window; everything below is for the jsdom tests.
const jsdom = typeof window !== 'undefined'

afterEach(() => {
  if (!jsdom) return
  cleanup()
  localStorage.clear() // each test starts with the default layout
  reloadCharacters() // and every agent with its own character
})

if (jsdom) {
  // Tests run on a 1440 px desktop: width queries answer for that width, every other query (dark, reduced motion…) is
  // false. Set here, not left to jsdom, whose own matchMedia measures its 1024 px default window.
  const WIDTH = 1440
  const px = (q: string, edge: string) => Number(new RegExp(`${edge}-width:\\s*(\\d+)px`).exec(q)?.[1] ?? NaN)
  window.matchMedia = (query: string) =>
    ({
      matches: px(query, 'max') >= WIDTH || px(query, 'min') <= WIDTH,
      media: query,
      onchange: null,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
    }) as MediaQueryList

  // jsdom has no ResizeObserver or scrollIntoView; the command palette (cmdk) uses both.
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  Element.prototype.scrollIntoView ??= () => {}
}
