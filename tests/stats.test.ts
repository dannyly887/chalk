import { describe, expect, it } from 'vitest'
import { dumbbells, newRecord, oneRepMax, plannedSets, recentRecords, recordMarks, recordsFor, seriesFor, shiftWeek, sinceLast, stuckLifts, summary, weeklySets, weekStart, type Lifter } from '../src/lib/stats'
import { seedExercises } from '../src/lib/seed'
import { DAY, entry, ex, group, item, target, workout } from './helpers'

const me: Lifter = { exercise: () => ex(), body: () => null }

describe('records', () => {
  const ws = [
    workout([item([group([entry(200, 1)], 'warmup'), group([entry(100, 10)]), group([entry(110, 3)])])], 2000),
    workout([item([group([entry(100, 8)])])], 1000),
  ]
  it('finds each record and ignores warm-ups', () => {
    const [{ side, records }] = recordsFor('bench', ws, 'lb', me)
    expect(side).toBe('both')
    expect(Object.fromEntries(records.map((r) => [r.label, Math.round(r.value)]))).toEqual({
      Heaviest: 110, 'Est. 1-rep max': 133, 'Most reps': 10, 'Session volume': 1330,
    })
  })
  it('leaves drop sets out of records and charts, but counts their volume', () => {
    const ws = [workout([item([group([entry(100, 8)]), group([entry(50, 20)], 'drop')])])]
    const values = Object.fromEntries(recordsFor('bench', ws, 'lb', me)[0].records.map((r) => [r.label, r.value]))
    expect(values['Most reps']).toBe(8)
    expect(values['Session volume']).toBe(1800)
    expect(seriesFor('bench', ws, 'reps', 'lb', me)[0].points[0].v).toBe(8)
  })
  it('keeps left and right records separate', () => {
    const r = recordsFor('bench', [workout([item([group([entry(30, 10, 'left'), entry(35, 8, 'right')])])])], 'lb', me)
    expect(r.map((x) => [x.side, x.records[0].value])).toEqual([['left', 30], ['right', 35]])
  })
  it('compares across units', () => {
    const r = recordsFor('bench', [workout([item([group([entry(100, 1)]), group([entry(50, 1, 'both', { unit: 'kg' })])])])], 'lb', me)
    expect(r[0].records[0].value).toBeCloseTo(110.23, 1)
  })
  it('estimates one-rep max only up to 12 reps', () => {
    expect(oneRepMax(100, 1)).toBe(100)
    expect(oneRepMax(100, 12)).toBeCloseTo(140)
    expect(oneRepMax(100, 20)).toBe(0)
  })
  it('announces a record only when there is something to beat on that side', () => {
    expect(newRecord(entry(100, 5), [], ex(), me)).toBeNull()
    expect(newRecord(entry(100, 5), [entry(90, 5)], ex(), me)).toBe('Heaviest yet')
    expect(newRecord(entry(100, 6), [entry(100, 5)], ex(), me)).toBe('Best est. 1-rep max')
    expect(newRecord(entry(100, 5), [entry(100, 5)], ex(), me)).toBeNull()
    expect(newRecord(entry(30, 5, 'left'), [entry(40, 5, 'right')], ex(), me)).toBeNull()
    expect(newRecord(entry(0, 12), [entry(0, 10)], ex(), me)).toBe('Most reps yet')
  })
})

describe('PR marks', () => {
  const past = [entry(100, 8), entry(100, 7)]
  const marks = (sets: ReturnType<typeof entry>[], before = past) => {
    const w = workout([item(sets.map((e) => group([e])))])
    const got = recordMarks('bench', w, before, me)
    return sets.map((e) => got.get(e) ?? null)
  }
  it('marks a set that beats earlier sessions and earlier sets that day', () => {
    expect(marks([entry(105, 6), entry(105, 6), entry(110, 5)])).toEqual(['Heaviest yet', null, 'Heaviest yet'])
    expect(marks([entry(100, 8), entry(100, 9)])).toEqual([null, 'Best est. 1-rep max'])
  })
  it('marks nothing in a first session, or on a side never done before', () => {
    expect(marks([entry(100, 8), entry(120, 8)], [])).toEqual([null, null])
    expect(marks([entry(120, 8, 'left')])).toEqual([null])
  })
})

describe('charts and totals', () => {
  it('gives one point per workout, oldest first', () => {
    const ws = [workout([item([group([entry(100, 5)]), group([entry(105, 3)])])], 2000), workout([item([group([entry(95, 5)])])], 1000)]
    expect(seriesFor('bench', ws, 'weight', 'lb', me)).toEqual([{ side: 'both', points: [{ t: 1000, v: 95 }, { t: 2000, v: 105 }] }])
  })
  it('counts a left/right pair as one set and skips warm-ups and drops', () => {
    const start = weekStart(Date.now())
    const w = workout([item([
      group([entry(1, 1)], 'warmup'), group([entry(30, 10, 'left'), entry(30, 10, 'right')]), group([entry(20, 10)], 'drop'),
    ])], start + 1000)
    expect(weeklySets(start, [w], [ex()]).get('chest')).toBe(1)
    expect(weeklySets(shiftWeek(start, -1), [w], [ex()]).size).toBe(0)
    expect(summary(w, 'lb', me)).toEqual({ sets: 1, volume: 800 })
  })
  it('starts weeks on Monday', () => {
    const sunday = new Date(2026, 11, 20, 23, 0).getTime()
    expect(new Date(weekStart(sunday)).getDate()).toBe(14)
    expect(new Date(weekStart(sunday + DAY)).getDate()).toBe(21)
  })
})

describe('dumbbells', () => {
  const curl = ex({ equipment: 'dumbbell', muscle: 'biceps' })
  const volume = (e: ReturnType<typeof ex>, sets: ReturnType<typeof entry>[]) =>
    summary(workout([item([group(sets)])]), 'lb', { ...me, exercise: () => e }).volume
  it('gives the same volume whether both arms are logged together or apart', () => {
    expect(volume(curl, [entry(20, 10)])).toBe(400)
    expect(volume(curl, [entry(20, 10, 'left'), entry(20, 10, 'right')])).toBe(400)
  })
  it('counts one dumbbell when that is all you hold', () => {
    expect(volume({ ...curl, dumbbells: 1 }, [entry(40, 10)])).toBe(400)
    const goblet = seedExercises().find((e) => e.name === 'Dumbbell Goblet Squat')!
    expect(volume(goblet, [entry(50, 10)])).toBe(500)
  })
  it('counts both dumbbells on each leg of a split squat', () => {
    expect(dumbbells(ex({ equipment: 'dumbbell', muscle: 'quads' }), 'left')).toBe(2)
    expect(dumbbells(ex({ equipment: 'cable', muscle: 'quads' }), 'left')).toBe(1)
  })
})

describe('body weight', () => {
  const pullUp = ex({ equipment: 'bodyweight', muscle: 'back' })
  const ws = [workout([item([group([entry(25, 6)])])])]
  const get = (e: ReturnType<typeof ex>, body: Lifter['body']) =>
    Object.fromEntries(recordsFor('bench', ws, 'lb', { exercise: () => e, body })[0].records.map((r) => [r.label, Math.round(r.value)]))
  it('is part of a pull-up estimate and volume, but not of the weight you added', () => {
    expect(get(pullUp, () => ({ weight: 175, unit: 'lb' }))).toEqual({ Heaviest: 25, 'Est. 1-rep max': 240, 'Most reps': 6, 'Session volume': 1200 })
  })
  it('gives no estimate when body weight was never logged', () => {
    expect(get(pullUp, () => null)).toEqual({ Heaviest: 25, 'Most reps': 6, 'Session volume': 150 })
  })
  it('is left out of ab work and push-ups', () => {
    expect(get({ ...pullUp, muscle: 'core' }, () => ({ weight: 175, unit: 'lb' }))['Session volume']).toBe(150)
  })
})

describe('recent records', () => {
  it('lists the newest per exercise and skips first sessions', () => {
    const ws = [
      workout([item([group([entry(5, 5)])], { exerciseId: 'new' })], 4000),
      workout([item([group([entry(110, 5)])]), item([group([entry(20, 5)])], { exerciseId: 'row' })], 3000),
      workout([item([group([entry(100, 5)])]), item([group([entry(30, 5)])], { exerciseId: 'row' })], 1000),
    ]
    const got = recentRecords(ws, 'lb', me, 5)
    expect(got.map((r) => [r.exerciseId, r.record.label, r.record.at])).toEqual([['bench', 'Heaviest', 3000]])
  })
})

describe('against last time', () => {
  const of = (...sets: ReturnType<typeof entry>[]) => item(sets.map((e) => group([e])))
  const last = of(entry(100, 8), entry(100, 7))
  it('looks at the heaviest set first, then total reps', () => {
    expect(sinceLast(of(entry(105, 6), entry(105, 6)), last, 'lb')).toEqual({ dir: 1, text: '5 lb heavier' })
    expect(sinceLast(of(entry(95, 12), entry(95, 12)), last, 'lb')).toEqual({ dir: -1, text: '5 lb lighter' })
    expect(sinceLast(of(entry(100, 8), entry(100, 8)), last, 'lb')).toEqual({ dir: 1, text: '1 more rep' })
    expect(sinceLast(of(entry(100, 7), entry(100, 6)), last, 'lb')).toEqual({ dir: -1, text: '2 fewer reps' })
    expect(sinceLast(of(entry(100, 8)), last, 'lb')).toEqual({ dir: -1, text: '1 fewer set' })
    expect(sinceLast(of(entry(100, 7), entry(100, 8)), last, 'lb')).toEqual({ dir: 0, text: 'Same' })
  })
  it('ignores warm-ups and unit rounding, and does not compare one arm with two', () => {
    const warm = item([group([entry(200, 1)], 'warmup'), group([entry(100, 8)]), group([entry(100, 7)])])
    expect(sinceLast(warm, last, 'lb')?.dir).toBe(0)
    expect(sinceLast(of(entry(45.4, 8, 'both', { unit: 'kg' }), entry(45.4, 7, 'both', { unit: 'kg' })), last, 'lb')?.dir).toBe(0)
    expect(sinceLast(of(entry(50, 8, 'left')), last, 'lb')).toBeNull()
  })
})

describe('stuck lifts', () => {
  const run = (tops: [number, number][], since = 0, lifter = me) =>
    stuckLifts(tops.map(([w, r], i) => workout([item([group([entry(w, r)])])], (i + 1) * 1000)).reverse(), 'lb', lifter, since)
  it('counts the sessions since the last new best', () => {
    expect(run([[100, 8], [100, 8], [100, 7], [100, 8]])).toEqual([{ exerciseId: 'bench', sessions: 3 }])
    expect(run([[100, 6], [100, 6], [100, 6], [100, 7]])).toEqual([])
    expect(run([[100, 8], [100, 8], [100, 8]])).toEqual([])
  })
  it('leaves out lifts you have stopped doing', () => {
    expect(run([[100, 8], [100, 8], [100, 8], [100, 8]], 5000)).toEqual([])
  })
  it('judges body weight by reps, and skips weighted pull-ups without a body weight', () => {
    const pullUps: Lifter = { exercise: () => ex({ equipment: 'bodyweight', muscle: 'back' }), body: () => null }
    expect(run([[0, 8], [0, 8], [0, 8], [0, 8]], 0, pullUps)[0].sessions).toBe(3)
    expect(run([[10, 8], [20, 6], [30, 5], [40, 4]], 0, pullUps)).toEqual([])
  })
})

describe('weekly target', () => {
  const plan = (id: string, exerciseId: string, sets: number, alternateOf: string | null = null) => ({
    id, name: id, position: 0, alternateOf, updatedAt: 1, deleted: false,
    items: [{ id: `${id}-1`, exerciseId, restSec: 60, ...target({ sets }) }],
  })
  const all = [ex(), ex({ id: 'row', muscle: 'back' })]
  const routines = [plan('A', 'bench', 2), plan('B', 'row', 4, 'A'), plan('C', 'bench', 3)]
  const start = weekStart(Date.now())
  const got = (ws: ReturnType<typeof workout>[]) => Object.fromEntries(plannedSets(start, routines, ws, all))
  it('takes one of each A and B pair: the one due, or the one already done this week', () => {
    expect(got([])).toEqual({ chest: 5 })
    const didA = (at: number) => ({ ...workout([], at), routineId: 'A' })
    expect(got([didA(start - DAY)])).toEqual({ back: 4, chest: 3 })
    expect(got([didA(start + 1000)])).toEqual({ chest: 5 })
  })
})
