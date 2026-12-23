import { FOOD_TABLES, TABLES, type Data } from '../storage/types'
import { EQUIPMENT, MUSCLES } from '../types'
import { isUuid } from './ids'

export interface Backup { app: 'chalk'; version: 1; exportedAt: string; data: Data }

/** Deleted records go in too, so a merge can't bring them back on another phone. */
export const makeBackup = (data: Data): Backup => ({
  app: 'chalk',
  version: 1,
  exportedAt: new Date().toISOString(),
  data,
})

// A small checker: each function throws with the path of the first thing that is wrong.
type Check = (v: unknown, at: string) => void
const fail = (at: string, want: string): never => { throw new Error(`${at} should be ${want}`) }
const str: Check = (v, at) => { if (typeof v !== 'string') fail(at, 'text') }
const id: Check = (v, at) => { if (!isUuid(v)) fail(at, 'a UUID') }
const bool: Check = (v, at) => { if (typeof v !== 'boolean') fail(at, 'true or false') }
const num: Check = (v, at) => { if (typeof v !== 'number' || !Number.isFinite(v) || v < 0) fail(at, 'a number of 0 or more') }
const positive: Check = (v, at) => { num(v, at); if (v === 0) fail(at, 'more than 0') }
const whole: Check = (v, at) => { num(v, at); if (!Number.isInteger(v)) fail(at, 'a whole number') }
const count: Check = (v, at) => { whole(v, at); if ((v as number) < 1 || (v as number) > 100) fail(at, 'a whole number from 1 to 100') }
const orNull = (c: Check): Check => (v, at) => { if (v !== null) c(v, at) }
const optional = (c: Check): Check => (v, at) => { if (v !== undefined) c(v, at) }
const oneOf = (list: readonly unknown[]): Check => (v, at) => { if (!list.includes(v)) fail(at, `one of ${list.join(', ')}`) }
const listOf = (c: Check): Check => (v, at) => {
  if (!Array.isArray(v)) return fail(at, 'a list')
  v.forEach((x, i) => c(x, `${at}[${i}]`))
}
const shape = (fields: Record<string, Check>): Check => (v, at) => {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return fail(at, 'an object')
  for (const [k, c] of Object.entries(fields)) c((v as Record<string, unknown>)[k], `${at}.${k}`)
}
const day: Check = (v, at) => {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v) || Number.isNaN(Date.parse(v))) fail(at, 'a date like 2026-01-31')
}

const unit = oneOf(['lb', 'kg'])
const target = { sets: count, repsMin: whole, repsMax: whole, weight: num, unit, rir: orNull(num) }
const two = oneOf([1, 2])
const setup = shape({ ratio: two, handles: two })
const use = shape({ ratio: two, handles: two, plates: count, addon: bool })
const sidesMatch: Check = (v, at) => {
  const sides = (v as { side: string }[]).map((e) => e.side).join()
  if (!['both', 'left', 'right', 'left,right', 'right,left'].includes(sides)) fail(at, 'one entry for both sides, or left and right')
}
const entries: Check = (v, at) => {
  listOf(shape({
    side: oneOf(['both', 'left', 'right']), weight: num, unit, stack: orNull(use), reps: whole, rir: orNull(num), doneAt: num,
  }))(v, at)
  sidesMatch(v, at)
}
const row = { id, updatedAt: num, deleted: bool }
const serving = { name: str, serving: str, grams: orNull(positive), kcal: num, protein: num }
const ROWS: Record<keyof Data, Check> = {
  exercises: shape({
    ...row, name: str, muscle: oneOf(MUSCLES), equipment: oneOf(EQUIPMENT), unilateral: bool, note: str,
    stack: orNull(setup), dumbbells: optional(two),
  }),
  routines: shape({
    ...row, name: str, position: num, alternateOf: orNull(id),
    items: listOf(shape({ id, exerciseId: id, restSec: whole, ...target })),
  }),
  workouts: shape({
    ...row, routineId: orNull(id), name: str, gymId: orNull(id), startedAt: num, finishedAt: num, note: str,
    items: listOf(shape({
      id, exerciseId: id, swappedFrom: orNull(id), target: shape(target), restSec: whole,
      groups: listOf(shape({ id, kind: oneOf(['work', 'warmup', 'drop', 'failure']), entries })),
    })),
  }),
  gyms: shape({
    ...row, name: str, equipment: listOf(oneOf(EQUIPMENT)),
    dumbbells: orNull(shape({ unit, weights: listOf(positive) })),
    stack: orNull(shape({ unit, perPlate: positive, plates: count, addon: num })),
  }),
  bodyweights: shape({ ...row, day, weight: num, unit }),
  foods: shape({ ...row, ...serving }),
  diary: shape({
    ...row, ...serving, day, at: num, foodId: orNull(id), amount: positive, unit: oneOf(['serving', 'g', 'oz']),
  }),
  settings: shape({
    ...row, unit, step: shape({ lb: positive, kg: positive }), restSec: whole, restBetweenSides: bool, sound: bool, vibrate: bool,
    keepAwake: bool, trackRir: bool, gymId: orNull(id), kcalTarget: optional(num), proteinTarget: optional(num),
  }),
}

/** Reads a backup file and checks all of it. Throws a readable message and changes nothing if it is off. */
export function parseBackup(text: string): Backup {
  let raw: Backup
  try { raw = JSON.parse(text) } catch { throw new Error('This file is not valid JSON.') }
  if (raw?.app !== 'chalk' || typeof raw.data !== 'object' || !raw.data) throw new Error('This is not a Chalk backup.')
  if (raw.version !== 1) throw new Error('This backup comes from a newer version of Chalk. Update the app first.')
  for (const t of FOOD_TABLES) raw.data[t] ??= []
  try {
    for (const t of TABLES) {
      listOf(ROWS[t])(raw.data[t], t)
      if (new Set(raw.data[t].map((r) => r.id)).size !== raw.data[t].length) fail(t, 'free of repeated ids')
    }
    const known = new Set(raw.data.exercises.map((e) => e.id))
    for (const holder of [...raw.data.routines, ...raw.data.workouts])
      for (const i of holder.items) if (!known.has(i.exerciseId)) fail(`An exercise in "${holder.name}"`, 'included in the file')
  } catch (e) {
    throw new Error(`This backup is damaged. ${(e as Error).message}.`)
  }
  return raw
}
