import { describe, expect, it } from 'vitest'

import { daypart } from './daypart'

describe('daypart', () => {
  it('splits the clock into dawn, day, dusk and night', () => {
    expect([4, 5, 8, 9, 16, 17, 19, 20, 23, 0].map(daypart)).toEqual([
      'night',
      'dawn',
      'dawn',
      'day',
      'day',
      'dusk',
      'dusk',
      'night',
      'night',
      'night',
    ])
  })
})
