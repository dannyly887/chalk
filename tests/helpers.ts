import type { Exercise, SetEntry, SetGroup, SetKind, Side, Target, Workout, WorkoutItem } from '../src/types'
import { uuid } from '../src/lib/ids'
let n = 0
export const DAY = 86400000
export const ex = (over: Partial<Exercise> = {}): Exercise => ({
  id: 'bench', name: 'Bench', muscle: 'chest', equipment: 'barbell', unilateral: false, note: '', stack: null, updatedAt: 1, deleted: false, ...over,
})
export const target = (over: Partial<Target> = {}): Target => ({ sets: 3, repsMin: 8, repsMax: 12, weight: 100, unit: 'lb', rir: null, ...over })
export const entry = (weight: number, reps: number, side: Side = 'both', over: Partial<SetEntry> = {}): SetEntry => ({
  side, weight, unit: 'lb', stack: null, reps, rir: null, doneAt: 1000 + n++, ...over,
})
export const group = (entries: SetEntry[], kind: SetKind = 'work'): SetGroup => ({ id: uuid(), kind, entries })
export const item = (groups: SetGroup[], over: Partial<WorkoutItem> = {}): WorkoutItem => ({
  id: uuid(), exerciseId: 'bench', swappedFrom: null, target: target(), restSec: 90, groups, ...over,
})
export const workout = (items: WorkoutItem[], startedAt = 1000): Workout => ({
  id: uuid(), routineId: null, name: 'W', gymId: null, startedAt, finishedAt: startedAt + 1, note: '', items, updatedAt: 1, deleted: false,
})
