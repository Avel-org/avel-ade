import { describe, expect, it } from 'vitest'

import { matchesGlob } from './glob'

describe('matchesGlob', () => {
  const protectedPaths = ['tests/**', 'vitest.config.ts', '.github/workflows/**']
  it('matches the protected paths, at any depth under **', () => {
    expect(matchesGlob('tests/refunds/window.spec.ts', protectedPaths)).toBe(true)
    expect(matchesGlob('vitest.config.ts', protectedPaths)).toBe(true)
    expect(matchesGlob('.github/workflows/check.yml', protectedPaths)).toBe(true)
  })
  it('leaves everything else alone', () => {
    expect(matchesGlob('src/api/refunds/window.ts', protectedPaths)).toBe(false)
    expect(matchesGlob('src/tests/helper.ts', protectedPaths)).toBe(false)
    expect(matchesGlob('vitestXconfig.ts', protectedPaths)).toBe(false)
  })
  it('keeps * inside one folder', () => {
    expect(matchesGlob('src/api/refunds/window.ts', ['src/api/*/window.ts'])).toBe(true)
    expect(matchesGlob('src/api/a/b/window.ts', ['src/api/*/window.ts'])).toBe(false)
  })
})
