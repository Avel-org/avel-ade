import { describe, expect, it } from 'vitest'

import { THREAD } from '@/demo/dispatch'

import { foldBranches, railsOf, seatStates, soloItems, soloRails } from './thread-model'

const ids = (items: { id: string }[]) => items.map((t) => t.id)

describe('the thread as data', () => {
  it('folds a finished branch to its fork and join lines, and opens it again', () => {
    const folded = ids(foldBranches(THREAD, new Set()))
    expect(folded).toContain('s0')
    expect(folded).toContain('s2')
    expect(folded).not.toContain('s1')
    expect(ids(foldBranches(THREAD, new Set([branchOf('s0')])))).toContain('s1')
  })

  it('gives one agent its own side: what you wrote it, what it said, and the handoffs it was part of', () => {
    const iyo = ids(soloItems('Iyo', THREAD))
    expect(iyo).toEqual(expect.arrayContaining(['p', 'y1', 'i1', 's0', 's2', 'b2']))
    expect(iyo).not.toContain('s1') // Sable's answer is in Sable's thread
    const sable = ids(soloItems('Sable', THREAD))
    expect(sable).toEqual(expect.arrayContaining(['p', 's1']))
    expect(sable).not.toContain('y1') // you wrote that to Iyo
  })

  it('follows the driver, whoever it is', () => {
    expect(seatStates('Iyo', true)).toEqual({ Iyo: 'waiting', Brennan: 'done', Sable: 'done' })
    expect(seatStates('Brennan', false)).toEqual({ Iyo: 'done', Brennan: 'working', Sable: 'done' })
  })

  it('draws one rail per entry: the package starts it, a fork branches off and its join comes back', () => {
    const items = foldBranches(THREAD, new Set())
    const rails = railsOf(items)
    expect(rails).toHaveLength(items.length)
    expect(rails[0]).toEqual({ through: [], from: 0 })
    const fork = items.findIndex((t) => t.id === 's0')
    const join = items.findIndex((t) => t.id === 's2')
    expect(rails[fork]!.fork).toEqual([0, 1])
    expect(rails[join]!.join).toEqual([1, 0])
    // after the join, only the main line runs on
    expect(rails[join + 1]!.through).toEqual([0])
    expect(
      soloRails(items)
        .slice(1)
        .every((r) => r.through.length === 1 || r.to === 0),
    ).toBe(true)
  })
})

function branchOf(id: string) {
  const t = THREAD.find((x) => x.id === id)
  return t && t.kind === 'fork' ? t.branch : ''
}
