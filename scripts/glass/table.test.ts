// @vitest-environment node
import { expect, it } from 'vitest'

import TABLE from '../../src/features/glass/glass-table.json' with { type: 'json' }
import { inputHash } from './inputs.ts'

it('the glass table is up to date: run `npm run glass` after changing a theme, a wallpaper or a glass constant', () => {
  expect(TABLE.inputHash).toBe(inputHash())
})
