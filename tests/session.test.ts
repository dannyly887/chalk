import { describe, expect, it } from 'vitest'
import { addWarmups, changesToKeep, goalFor, nextInRotation, buildGroups, buildItem, logged, nextUp, previous, setLoad, setSides, startWorkout, swapItem, swapRoutine, useGoal } from '../src/lib/session'
import { convertLoad, loader, showWeight, stepTo } from '../src/lib/units'
import { SELECTTECH_552 } from '../src/lib/seed'
import type { SetGroup } from '../src/types'
import { entry, ex, group, item, target, workout } from './helpers'

const five = loader(5, 'lb')
const flat = (g: SetGroup[]) => g.map((x) => x.entries.map((e) => [e.side, e.weight, e.reps]))

describe('units', () => {
  it('keeps a weight exact in its own unit and rounds a converted load to a half', () => {
    expect(convertLoad(137.25, 'lb', 'lb')).toBe(137.25)
    expect(convertLoad(135, 'lb', 'kg')).toBe(61)
    expect(showWeight(135, 'lb', 'kg')).toBe('61.2')
  })
  it('steps to the next multiple and never below zero', () => {
    expect(stepTo(61, 2.5, 1)).toBe(62.5)
    expect(stepTo(62.5, 2.5, -1)).toBe(60)
    expect(stepTo(2, 5, -1)).toBe(0)
    expect(stepTo(0.3, 0.1, 1)).toBe(0.4)
  })
})

describe('prefill', () => {
  it('uses the routine target when there is no history', () => {
    expect(flat(buildGroups(target(), false, null, 'lb'))).toEqual(Array(3).fill([['both', 100, 8]]))
  })
  it('matches each set to the same set last time, and repeats the last one for extra sets', () => {
    const last = item([group([entry(45, 10)], 'warmup'), group([entry(135, 8)]), group([entry(130, 7)])])
    const g = buildGroups(target(), false, last, 'lb')
    expect(g.map((x) => x.kind)).toEqual(['warmup', 'work', 'work', 'work'])
    expect(flat(g)).toEqual([[['both', 45, 10]], [['both', 135, 8]], [['both', 130, 7]], [['both', 130, 7]]])
    expect(g.every((x) => x.entries.every((e) => e.doneAt === null))).toBe(true)
  })
  it('keeps left and right apart', () => {
    const last = item([group([entry(30, 10, 'left'), entry(35, 9, 'right')])])
    expect(flat(buildGroups(target({ sets: 1 }), true, last, 'lb'))).toEqual([[['left', 30, 10], ['right', 35, 9]]])
    // Going back to both sides takes the lighter one.
    expect(flat(buildGroups(target({ sets: 1 }), false, last, 'lb'))).toEqual([[['both', 30, 10]]])
  })
  it('takes the newest session and skips ones with only warm-ups', () => {
    const w = [
      workout([item([group([entry(60, 5)], 'warmup')])], 3000),
      workout([item([group([entry(140, 6)])])], 2000),
      workout([item([group([entry(120, 9)])])], 1000),
    ]
    expect(buildItem(ex(), target({ sets: 1 }), 90, w, 'lb').groups[0].entries[0].weight).toBe(140)
  })
  it('keeps drop sets in place and drops ones past the target', () => {
    const last = item([group([entry(100, 8)]), group([entry(70, 8)], 'drop'), group([entry(100, 8)]), group([entry(60, 8)], 'drop')])
    expect(buildGroups(target({ sets: 1 }), false, last, 'lb').map((g) => g.kind)).toEqual(['work', 'drop'])
  })
})

describe('logging', () => {
  it('walks left, right, next set, next exercise, then back to what was skipped', () => {
    const a = buildItem(ex({ unilateral: true }), target({ sets: 1 }), 90, [], 'lb')
    const b = buildItem(ex({ id: 'row' }), target({ sets: 1 }), 90, [], 'lb')
    const w = workout([a, b])
    expect(nextUp(w)?.side).toBe('left')
    a.groups[0].entries[0].doneAt = 1
    expect(nextUp(w, a.id)?.side).toBe('right')
    expect(nextUp(w, b.id)?.itemId).toBe(b.id)
    b.groups[0].entries[0].doneAt = 1
    expect(nextUp(w, b.id)).toMatchObject({ itemId: a.id, side: 'right' })
    a.groups[0].entries[1].doneAt = 1
    expect(nextUp(w, a.id)).toBeNull()
  })
  it('carries a changed weight to matching later sets only', () => {
    const last = item([group([entry(100, 8)]), group([entry(100, 8)]), group([entry(90, 8)])])
    const i = item(buildGroups(target(), false, last, 'lb'))
    setLoad(i, i.groups[1], i.groups[1].entries[0], { weight: 105, unit: 'lb', stack: null })
    expect(i.groups.map((g) => g.entries[0].weight)).toEqual([100, 105, 90])
    setLoad(i, i.groups[0], i.groups[0].entries[0], { weight: 110, unit: 'lb', stack: null })
    expect(i.groups.map((g) => g.entries[0].weight)).toEqual([110, 105, 90])
  })
  it('does not touch the other side when the sides differ', () => {
    const last = item([group([entry(20, 8, 'left'), entry(25, 8, 'right')])])
    const i = item(buildGroups(target({ sets: 2 }), true, last, 'lb'))
    setLoad(i, i.groups[0], i.groups[0].entries[0], { weight: 22.5, unit: 'lb', stack: null })
    expect(flat(i.groups)).toEqual(Array(2).fill([['left', 22.5, 8], ['right', 25, 8]]))
  })
  it('switches sides for sets still to do and leaves logged ones alone', () => {
    const i = item([group([entry(50, 8)]), ...buildGroups(target({ sets: 1, weight: 50 }), false, null, 'lb')])
    setSides(i, true)
    expect(i.groups.map((g) => g.entries.length)).toEqual([1, 2])
    setSides(i, false)
    expect(i.groups[1].entries).toHaveLength(1)
  })
  it('works out warm-ups from the working weight, before the first set to do', () => {
    const i = item(buildGroups(target({ weight: 135 }), false, null, 'lb'))
    addWarmups(i, false, 'lb', five)
    expect(flat(i.groups).slice(0, 3)).toEqual([[['both', 70, 8]], [['both', 100, 4]], [['both', 135, 8]]])
    addWarmups(i, false, 'lb', five)
    expect(i.groups.map((g) => g.kind)).toEqual(['warmup', 'warmup', 'warmup', 'work', 'work', 'work'])
    expect(flat(i.groups)[2]).toEqual([['both', 100, 4]])
  })
  it('skips warm-ups that round to the same weight, and always gives at least one', () => {
    const warm = (weight: number) => {
      const i = item(buildGroups(target({ sets: 1, weight }), false, null, 'lb'))
      return flat(addWarmups(i, false, 'lb', five))
    }
    expect(warm(10)).toEqual([[['both', 5, 8]]])
    expect(warm(0)).toEqual([[['both', 0, 4]]])
  })
  it('keeps to the same later sets while a weight is typed', () => {
    const i = item([60, 60, 5].map((n) => group([entry(n, 8, 'both', { doneAt: null })])))
    const [g] = i.groups
    const lb = (weight: number) => ({ weight, unit: 'lb' as const, stack: null })
    const follow = setLoad(i, g, g.entries[0], lb(5))
    setLoad(i, g, g.entries[0], lb(52.5), follow)
    expect(i.groups.map((x) => x.entries[0].weight)).toEqual([52.5, 52.5, 5])
  })
  it('drops everything not done when finishing', () => {
    const w = workout([item([group([entry(1, 1, 'left'), entry(1, 1, 'right', { doneAt: null })]), group([entry(1, 1, 'both', { doneAt: null })])]), item([group([entry(1, 1, 'both', { doneAt: null })])])])
    const l = logged(w)
    expect(l.items).toHaveLength(1)
    expect(l.items[0].groups.map((g) => g.entries.map((e) => e.side))).toEqual([['left']])
  })
})

describe('swapping', () => {
  const db = ex({ id: 'db', name: 'DB', equipment: 'dumbbell' })
  it('replaces an untouched exercise and fills in the new one from its own history', () => {
    const w = workout([buildItem(ex(), target(), 90, [], 'lb')])
    const past = [workout([item([group([entry(55, 11)])], { exerciseId: 'db' })])]
    const s = swapItem(w, w.items[0].id, db, past, 'lb')!
    expect(w.items).toHaveLength(1)
    expect(s).toMatchObject({ exerciseId: 'db', swappedFrom: 'bench' })
    expect(s.groups.map((g) => g.entries[0].weight)).toEqual([55, 55, 55])
    // Swapping back clears the marker.
    expect(swapItem(w, s.id, ex(), [], 'lb')!.swappedFrom).toBeNull()
  })
  it('never carries the old weight to an exercise you have not done', () => {
    const w = workout([buildItem(ex(), target({ weight: 225 }), 90, [], 'lb')])
    expect(swapItem(w, w.items[0].id, db, [], 'lb')!.groups[0].entries[0].weight).toBe(0)
  })
  it('keeps logged sets with the original and moves the rest', () => {
    const w = workout([buildItem(ex(), target(), 90, [], 'lb')])
    w.items[0].groups[0].entries[0].doneAt = 5
    const s = swapItem(w, w.items[0].id, db, [], 'lb')!
    expect(w.items.map((i) => [i.exerciseId, i.groups.length])).toEqual([['bench', 1], ['db', 2]])
    expect(s.target.sets).toBe(2)
  })
  it('changes the whole routine but keeps what was logged', () => {
    const w = workout([buildItem(ex(), target(), 90, [], 'lb'), buildItem(db, target(), 90, [], 'lb')])
    w.items[0].groups[0].entries[0].doneAt = 5
    const row = ex({ id: 'row' })
    const items = [ex(), row].map((e) => ({ id: e.id, exerciseId: e.id, restSec: 60, ...target() }))
    swapRoutine(w, { id: 'r2', name: 'Pull', items, position: 0, alternateOf: null, updatedAt: 1, deleted: false }, [ex(), db, row], [], 'lb')
    expect(w.items.map((i) => i.exerciseId)).toEqual(['bench', 'row'])
    expect(w).toMatchObject({ name: 'Pull', routineId: 'r2' })
  })
  it('skips a routine exercise that no longer exists', () => {
    const r = { id: 'r', name: 'R', position: 0, alternateOf: null, updatedAt: 1, deleted: false, items: [{ id: 'x', exerciseId: 'gone', restSec: 60, ...target() }] }
    expect(startWorkout(r, [ex()], [], 'lb', null).items).toEqual([])
  })
})

describe('goal for each set', () => {
  const sets = (...reps: number[]) => item(reps.map((r) => group([entry(100, r)])))
  const goals = (last: ReturnType<typeof item> | null, t = target(), loads = five) => {
    const i = item(buildGroups(t, false, last, 'lb'), { target: t })
    return i.groups.map((g) => goalFor(i, g, 'both', last, ex(), loads, 'lb'))
  }
  it('says nothing without history', () => expect(goals(null)[0]).toBeNull())
  it('adds weight only when every set reaches the top', () => {
    expect(goals(sets(12, 12, 12))[0]).toMatchObject({ heavier: true, load: { weight: 105 }, reps: 8 })
    expect(goals(sets(12, 12, 11)).map((g) => [g?.heavier, g?.reps])).toEqual([[false, 12], [false, 12], [false, 12]])
    expect(goals(sets(12, 12)).map((g) => g?.heavier)).toEqual([false, false, undefined])
  })
  it('asks for one more rep than that same set last time', () =>
    expect(goals(sets(10, 9, 8)).map((g) => g?.reps)).toEqual([11, 10, 9]))
  it('needs both sides to reach the top', () => {
    const last = item([group([entry(30, 12, 'left'), entry(30, 10, 'right')])])
    const i = item(buildGroups(target({ sets: 1 }), true, last, 'lb'), { target: target({ sets: 1 }) })
    expect(goalFor(i, i.groups[0], 'right', last, ex(), five, 'lb')).toMatchObject({ heavier: false, reps: 11 })
  })
  it('ignores warm-ups', () => {
    const last = item([group([entry(45, 5)], 'warmup'), group([entry(100, 12)])])
    expect(goals(last, target({ sets: 1 }))).toMatchObject([null, { heavier: true }])
  })
  it('moves later sets along with more weight, but one more rep is for this set', () => {
    const up = item(buildGroups(target({ sets: 2 }), false, sets(12, 12), 'lb'), { target: target({ sets: 2 }) })
    useGoal(up, up.groups[0], up.groups[0].entries[0], goalFor(up, up.groups[0], 'both', sets(12, 12), ex(), five, 'lb')!)
    expect(flat(up.groups)).toEqual([[['both', 105, 8]], [['both', 105, 8]]])
    const rep = item(buildGroups(target({ sets: 2 }), false, sets(9, 9), 'lb'), { target: target({ sets: 2 }) })
    useGoal(rep, rep.groups[0], rep.groups[0].entries[0], goalFor(rep, rep.groups[0], 'both', sets(9, 9), ex(), five, 'lb')!)
    expect(flat(rep.groups)).toEqual([[['both', 100, 10]], [['both', 100, 9]]])
  })
})

describe('keeping today’s changes', () => {
  const slot = (exerciseId: string, sets = 2) => ({ ...target({ sets }), id: 's-' + exerciseId, exerciseId, restSec: 90 })
  const routine = { id: 'r', name: 'Push', items: [slot('press'), slot('fly')], position: 0, alternateOf: null, updatedAt: 1, deleted: false }
  const did = (exerciseId: string, sets: number, swappedFrom: string | null = null) =>
    item(Array.from({ length: sets }, () => group([entry(50, 8)])), { exerciseId, swappedFrom })
  it('finds nothing in a workout that followed the plan or fell short of it', () => {
    expect(changesToKeep(routine, workout([did('press', 2), did('fly', 2)]))).toBeNull()
    expect(changesToKeep(routine, workout([did('press', 1)]))).toBeNull()
  })
  it('keeps swaps, extra sets and added exercises, and drops a weight planned for the old exercise', () => {
    const got = changesToKeep(routine, workout([did('press', 3), did('dbfly', 2, 'fly'), did('curl', 2)]))
    expect(got).toMatchObject({ swaps: 1, sets: 1, added: 1 })
    expect(got?.items.map((i) => [i.exerciseId, i.sets, i.weight])).toEqual([['press', 3, 100], ['dbfly', 2, 0], ['curl', 2, 100]])
  })
  it('leaves the plan alone when an exercise was swapped halfway, and ignores sets not done', () => {
    expect(changesToKeep(routine, workout([did('press', 2), did('fly', 1), did('dbfly', 1, 'fly')]))).toBeNull()
    const open = did('press', 2)
    open.groups.push(group([entry(50, 8, 'both', { doneAt: null })]))
    expect(changesToKeep(routine, workout([open]))).toBeNull()
  })
})

describe('real dumbbells', () => {
  const rack = loader(5, 'lb', SELECTTECH_552)
  it('steps through the settings the dumbbell has', () => {
    expect([rack.up(22.5), rack.up(25), rack.up(50), rack.up(52.5)]).toEqual([25, 30, 52.5, 52.5])
    expect([rack.down(52.5), rack.down(25), rack.down(5), rack.down(0)]).toEqual([50, 22.5, 0, 0])
    expect(rack.snap(26)).toBe(25)
  })
  it('aims for the next setting, and for reps once there is nothing heavier', () => {
    const goal = (w: number) => {
      const last = item([group([entry(w, 12)])])
      const i = item(buildGroups(target({ sets: 1 }), false, last, 'lb'), { target: target({ sets: 1 }) })
      return goalFor(i, i.groups[0], 'both', last, ex(), rack, 'lb')
    }
    expect(goal(50)).toMatchObject({ load: { weight: 52.5 }, reps: 8, heavier: true })
    expect(goal(52.5)).toMatchObject({ load: { weight: 52.5 }, reps: 13, heavier: false })
  })
})

describe('rotation', () => {
  const r = (id: string, alternateOf: string | null = null) => ({ id, name: id, items: [], position: 0, alternateOf, updatedAt: 1, deleted: false })
  it('goes through every day and takes turns with B versions', () => {
    const all = [r('push'), r('upper'), r('upperB', 'upper'), r('lower'), r('lowerB', 'lower')]
    const done: ReturnType<typeof workout>[] = []
    const seen = Array.from({ length: 7 }, (_, n) => {
      const next = nextInRotation(all, done)!
      done.unshift({ ...workout([], n), routineId: next.id })
      return next.id
    })
    expect(seen).toEqual(['push', 'upper', 'lower', 'push', 'upperB', 'lowerB', 'push'])
  })
  it('copes with no routines and with a B whose A is gone', () => {
    expect(nextInRotation([], [])).toBeNull()
    expect(nextInRotation([r('b', 'gone')], [])?.id).toBe('b')
  })
})

describe('last time, set by set', () => {
  const last = item([group([entry(50, 5)], 'warmup'), group([entry(100, 8)]), group([entry(95, 7, 'left'), entry(90, 6, 'right')]), group([entry(60, 12)], 'drop')])
  const today = item([group([entry(0, 1)]), group([entry(0, 1, 'left'), entry(0, 1, 'right')]), group([entry(0, 1)]), group([entry(0, 1)], 'warmup')])
  const at = (n: number, side: 'both' | 'left' | 'right') => previous(today, today.groups[n], side, last)?.weight ?? null
  it('matches working sets with working sets and warm-ups with warm-ups, on the same side', () => {
    expect(at(0, 'both')).toBe(100)
    expect(at(1, 'left')).toBe(95)
    expect(at(1, 'right')).toBe(90)
    expect(at(3, 'both')).toBe(50)
  })
  it('has nothing for an extra set or a first session', () => {
    expect(at(2, 'both')).toBeNull()
    expect(previous(today, today.groups[0], 'both', null)).toBeNull()
  })
})
