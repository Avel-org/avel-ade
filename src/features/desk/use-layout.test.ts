import { describe, expect, it } from 'vitest'

import { clampSize, dockForKey, readLayout, SIZE } from './use-layout'

const starts = { workspace: SIZE.workspace.start, output: SIZE.output.start, agent: SIZE.agent.start }
const key = (k: Partial<KeyboardEvent>) =>
  dockForKey({ ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, key: '', code: '', ...k })

describe('the desk layout', () => {
  it('starts with the code given the room: only the agent open, every dock at its starting size', () => {
    expect(readLayout(null)).toEqual({ workspace: false, output: false, agent: true, size: starts })
    expect(readLayout(null).size).toEqual({ workspace: 248, agent: 600, output: 300 })
  })

  it('keeps only the right kinds, and clamps sizes to each dock’s range', () => {
    const raw = JSON.stringify({
      workspace: 'yes',
      output: true,
      agent: false,
      size: { workspace: 9999, agent: 10, output: 'tall' },
    })
    expect(readLayout(raw)).toEqual({
      workspace: false,
      output: true,
      agent: false,
      size: { workspace: SIZE.workspace.max, agent: SIZE.agent.min, output: SIZE.output.start },
    })
    expect(readLayout(JSON.stringify({ size: { workspace: Infinity } })).size.workspace).toBe(SIZE.workspace.start)
  })

  it('survives a bad value', () => {
    for (const raw of ['{not json', '42', 'null'])
      expect(readLayout(raw)).toEqual({ workspace: false, output: false, agent: true, size: starts })
  })

  it('rounds to whole pixels', () => {
    expect(clampSize('agent', 433.6)).toBe(434)
    expect(readLayout(JSON.stringify({ size: { output: 250.4 } })).size.output).toBe(250)
  })

  it('maps the keys: Ctrl+B, Ctrl+J, Ctrl+Alt+B (Option+B on a Mac types ∫), and nothing with Shift', () => {
    expect(key({ ctrlKey: true, key: 'b', code: 'KeyB' })).toBe('workspace')
    expect(key({ metaKey: true, key: 'j', code: 'KeyJ' })).toBe('output')
    expect(key({ ctrlKey: true, altKey: true, key: 'b', code: 'KeyB' })).toBe('agent')
    expect(key({ metaKey: true, altKey: true, key: '∫', code: 'KeyB' })).toBe('agent')
    expect(key({ ctrlKey: true, shiftKey: true, key: 'B', code: 'KeyB' })).toBeNull()
    expect(key({ key: 'b', code: 'KeyB' })).toBeNull()
    expect(key({ ctrlKey: true, altKey: true, key: 'j', code: 'KeyJ' })).toBeNull()
  })
})
