import { describe, expect, it } from 'vitest'
import { addWarmups, buildGroups, buildItem, goalFor, setLoad, useGoal } from '../src/lib/session'
import { reform, stackLoad, stackWeight, toPlain, toStack } from '../src/lib/stack'
import { CENTR_3 } from '../src/lib/seed'
import { loader } from '../src/lib/units'
import type { Load, StackUse } from '../src/types'
import { entry, ex, group, item, target, workout } from './helpers'

const use = (plates: number, over: Partial<StackUse> = {}): StackUse => ({ plates, ratio: 2, handles: 1, addon: false, ...over })
const cable = ex({ id: 'cable', equipment: 'cable', stack: { ratio: 2, handles: 1 } })
const five = loader(5, 'lb')
const pinned = (u: StackUse, reps: number) => entry(0, reps, 'both', stackLoad(u, CENTR_3))

describe('weight stacks', () => {
  it('matches the whole table for one handle and both handles', () => {
    for (let p = 1; p <= 16; p++) {
      expect(stackWeight(use(p), CENTR_3)).toBe(p * 5)
      expect(stackWeight(use(p, { handles: 2 }), CENTR_3)).toBe(p * 10)
      expect(stackWeight(use(p, { ratio: 1 }), CENTR_3)).toBe(p * 10)
    }
  })
  it('adds 2.5 lb a side for the add-on at 2:1, and 5 at 1:1', () => {
    expect(stackWeight(use(7, { addon: true }), CENTR_3)).toBe(37.5)
    expect(stackWeight(use(7, { addon: true, handles: 2 }), CENTR_3)).toBe(75)
    expect(stackWeight(use(7, { addon: true, ratio: 1 }), CENTR_3)).toBe(75)
  })
  it('finds the pin for a typed weight, using the add-on when it fits', () => {
    expect(toStack(35, 'lb', use(1), CENTR_3).stack).toMatchObject({ plates: 7, addon: false })
    expect(toStack(37.5, 'lb', use(1), CENTR_3).stack).toMatchObject({ plates: 7, addon: true })
    expect(toStack(999, 'lb', use(1), CENTR_3).stack!.plates).toBe(16)
  })
  it('prefills the pin, ratio and add-on from last time', () => {
    const past = [workout([item([group([pinned(use(9, { ratio: 1, addon: true }), 7)])], { exerciseId: 'cable' })])]
    const e = buildItem(cable, target({ sets: 1 }), 60, past, 'lb', null, CENTR_3).groups[0].entries[0]
    expect(e).toMatchObject({ weight: 95, reps: 7, stack: { plates: 9, ratio: 1, addon: true } })
    // A gym without that stack gets the same weight in plain pounds.
    expect(buildItem(cable, target({ sets: 1 }), 60, past, 'lb').groups[0].entries[0]).toMatchObject({ weight: 95, stack: null })
  })
  it('carries a changed pin to later sets', () => {
    const last = item([group([pinned(use(5), 8)]), group([pinned(use(5), 8)])])
    const i = item(buildGroups(target({ sets: 2 }), false, last, 'lb', { spec: CENTR_3, setup: cable.stack! }))
    setLoad(i, i.groups[0], i.groups[0].entries[0], stackLoad(use(6), CENTR_3))
    expect(i.groups.map((g) => [g.entries[0].stack!.plates, g.entries[0].weight])).toEqual([[6, 30], [6, 30]])
    expect(i.groups[0].entries[0].stack).not.toBe(i.groups[1].entries[0].stack)
  })
  it('aims for the next pin and stops at the last one', () => {
    const t = target({ sets: 1 })
    const go = (p: number) => {
      const last = item([group([pinned(use(p), 12)])])
      const rig = { spec: CENTR_3, setup: use(1) }
      const i = item(buildGroups(t, false, last, 'lb', rig), { target: t })
      const [g] = i.groups
      useGoal(i, g, g.entries[0], goalFor(i, g, 'both', last, cable, five, 'lb', rig)!)
      return g.entries[0]
    }
    expect(go(7)).toMatchObject({ weight: 40, reps: 8, stack: { plates: 8 } })
    expect(go(16)).toMatchObject({ weight: 80, reps: 13, stack: { plates: 16 } })
  })
  it('works out warm-up pins from the working pin', () => {
    const rig = { spec: CENTR_3, setup: use(1) }
    const i = item(buildGroups(target({ sets: 1 }), false, item([group([pinned(use(8, { addon: true }), 8)])]), 'lb', rig))
    expect(addWarmups(i, false, 'lb', five, rig).map((g) => g.entries[0].stack)).toEqual([use(4), use(6)])
  })
})

describe('changing how a weight is written', () => {
  const lb = (weight: number): Load => ({ weight, unit: 'lb', stack: null })
  it('gives the exact weight back after a trip to kg', () => {
    for (const w of [135, 52.5, 7.5, 41]) {
      const e = lb(w)
      reform(e, toPlain(e, 'kg'))
      expect(e.unit).toBe('kg')
      reform(e, toPlain(e, 'lb'))
      expect(e).toEqual(lb(w))
    }
  })
  it('gives the exact weight back after a trip to plate numbers', () => {
    const e = lb(41)
    reform(e, toStack(41, 'lb', { ratio: 2, handles: 1 }, CENTR_3))
    expect(e.weight).not.toBe(41)
    reform(e, toPlain(e, 'lb'))
    expect(e).toEqual(lb(41))
  })
  it('keeps a change made in between', () => {
    const e = lb(135)
    reform(e, toPlain(e, 'kg'))
    e.weight = 70
    reform(e, toPlain(e, 'lb'))
    expect(e.weight).toBe(154.5)
  })
})
