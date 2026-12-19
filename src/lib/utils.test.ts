import { describe, expect, it } from 'vitest'

import { cn } from './utils'

describe('cn', () => {
  it('treats the type scale as sizes, not colours', () => {
    expect(cn('text-xs text-foreground', 'text-ui')).toBe('text-foreground text-ui')
    expect(cn('text-[length:inherit] text-muted-foreground', 'text-label')).toBe('text-muted-foreground text-label')
  })
})
