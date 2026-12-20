import { describe, expect, it } from 'vitest'

import { THREAD } from '@/demo/dispatch'
import type { Dispatch } from '@/contract/factory'
import { DISPATCHES, ROSTER } from '@/demo/dispatch'

import { foldBranches, railsOf, seatsOf, seatStates, soloItems, soloRails } from './thread-model'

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
    expect(iyo).not.toContain('s1') // Axis's answer is in Axis's thread
    const axis = ids(soloItems('Axis', THREAD))
    expect(axis).toEqual(expect.arrayContaining(['p', 's1']))
    expect(axis).not.toContain('y1') // you wrote that to Iyo
  })

  it('follows the driver, whoever it is', () => {
    expect(seatStates('Iyo', true)).toEqual({ Iyo: 'waiting', Brennan: 'done', Axis: 'done', Rigg: 'done' })
    // Iyo's dispatch is still running when someone else drives on this device
    expect(seatStates('Brennan', false)).toEqual({ Iyo: 'working', Brennan: 'working', Axis: 'done', Rigg: 'done' })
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

describe('a team from the factory', () => {
  it('reads each seat from its dispatch and the roster: role words, job, model, and who writes', () => {
    const seats = seatsOf(DISPATCHES, ROSTER, [])
    expect(seats.map((s) => [s.agent, s.does, s.writes])).toEqual([
      ['Iyo', 'builds it', true],
      ['Brennan', 'checks it against the plan', false],
      ['Axis', 'reviews the server side', false],
      ['Rigg', 'writes the tests', false],
    ])
    expect(seats[0]!.job).toBe('Builds integrations: payments, email, calendars')
  })

  it('takes a new role or agent as data: a dispatch for someone off the roster still shows', () => {
    const extra: Dispatch = {
      ...DISPATCHES[0]!,
      id: 'd-x',
      agent: 'Nova',
      role: 'review-security',
      state: 'blocked_on_you',
    }
    const [nova] = seatsOf([extra], ROSTER, [])
    expect(nova).toMatchObject({
      agent: 'Nova',
      does: 'checks its security',
      writes: false,
      job: 'Checks its security',
    })
    expect(seatStates('Iyo', false, [nova!])).toEqual({ Nova: 'waiting' })
  })

  it('never lets a read-only reviewer write, even dispatched to build', () => {
    const odd: Dispatch = { ...DISPATCHES[0]!, id: 'd-y', agent: 'Brennan', role: 'build' }
    expect(seatsOf([odd], ROSTER, [])[0]!.writes).toBe(false)
  })

  it('shows a parked dispatch as waiting on you, and a role it doesn’t know by its name', () => {
    const parked: Dispatch = { ...DISPATCHES[1]!, state: 'parked' }
    expect(seatStates('Iyo', false, seatsOf([parked], ROSTER, []))).toEqual({ Brennan: 'waiting' })
    const fresh = { ...DISPATCHES[0]!, id: 'd-z', agent: 'Nova', role: 'review-mobile' } as unknown as Dispatch
    expect(seatsOf([fresh], ROSTER, [])[0]).toMatchObject({ does: 'review-mobile', writes: false })
  })
})
