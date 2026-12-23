// The rules of a workout in progress. Pure functions on plain data, so they can be tested alone.
import { uuid } from './ids'
import { convert, type Loader } from './units'
import { nextLoad, rigFor, sameLoad, stackLoad, toPlain, toStack, type Rig } from './stack'
import type {
  Exercise, Load, Routine, RoutineItem, SetEntry, SetGroup, Side, StackSpec, Target, Unit, Workout, WorkoutItem,
} from '../types'

export const isWork = (g: SetGroup) => g.kind === 'work' || g.kind === 'failure'
export const isDone = (g: SetGroup) => g.entries.every((e) => e.doneAt !== null)
export const hasDone = (g: SetGroup) => g.entries.some((e) => e.doneAt !== null)

/** The most recent finished session that has a working set of this exercise. `workouts` is newest first. */
export function lastSession(exerciseId: string, workouts: Workout[]): { workout: Workout; item: WorkoutItem } | null {
  for (const workout of workouts) {
    const items = workout.items.filter((i) => i.exerciseId === exerciseId && i.groups.some(isWork))
    if (items.length === 1) return { workout, item: items[0] }
    // The same exercise twice in one workout reads as one longer list of sets.
    if (items.length) return { workout, item: { ...items[0], groups: items.flatMap((i) => i.groups) } }
  }
  return null
}

/** A past weight as it would be entered now: as a plate number if that is how this exercise is set up, or else plain. */
function asEntered(old: Load, unit: Unit, rig: Rig | null): Load {
  if (!rig) return toPlain(old, unit)
  if (!old.stack) return toStack(old.weight, old.unit, rig.setup, rig.spec)
  return stackLoad({ ...old.stack, plates: Math.min(old.stack.plates, rig.spec.plates) }, rig.spec)
}

function entryFor(side: Side, from: SetGroup | undefined, target: Target, unit: Unit, rig: Rig | null): SetEntry {
  let src: SetEntry | undefined
  if (from) {
    src = from.entries.find((e) => e.side === side) ?? from.entries.find((e) => e.side === 'both')
    // One side stands in for the other; the lighter one stands in for both.
    src ??= [...from.entries].sort((a, b) => convert(a.weight, a.unit, 'kg') - convert(b.weight, b.unit, 'kg'))[0]
  }
  const old: Load = src ?? { weight: target.weight, unit: target.unit, stack: null }
  return {
    side,
    ...asEntered(old, unit, rig),
    reps: src ? src.reps : target.repsMin,
    rir: null,
    doneAt: null,
  }
}

const newGroup = (
  kind: SetGroup['kind'],
  from: SetGroup | undefined,
  target: Target,
  unilateral: boolean,
  unit: Unit,
  rig: Rig | null,
): SetGroup => ({
  id: uuid(),
  kind,
  entries: (unilateral ? (['left', 'right'] as Side[]) : (['both'] as Side[])).map((s) => entryFor(s, from, target, unit, rig)),
})

/** Sets to do, each prefilled from the matching set last time. Falls back to the routine target. */
export function buildGroups(target: Target, unilateral: boolean, last: WorkoutItem | null, unit: Unit, rig: Rig | null = null): SetGroup[] {
  const make = (kind: SetGroup['kind'], from?: SetGroup) => newGroup(kind, from, target, unilateral, unit, rig)
  const out: SetGroup[] = []
  let work = 0
  let lastWork: SetGroup | undefined
  for (const g of last?.groups ?? []) {
    if (g.kind === 'warmup') out.push(make('warmup', g))
    else if (g.kind === 'drop') {
      if (work > 0 && work <= target.sets) out.push(make('drop', g))
    } else {
      work++
      if (work > target.sets) break
      lastWork = g
      out.push(make('work', g))
    }
  }
  for (; work < target.sets; work++) out.push(make('work', lastWork))
  return out
}

export function buildItem(
  ex: Exercise,
  target: Target,
  restSec: number,
  workouts: Workout[],
  unit: Unit,
  swappedFrom: string | null = null,
  spec: StackSpec | null = null,
): WorkoutItem {
  return {
    id: uuid(),
    exerciseId: ex.id,
    swappedFrom,
    target: { ...target },
    restSec,
    groups: buildGroups(target, ex.unilateral, lastSession(ex.id, workouts)?.item ?? null, unit, rigFor(ex, spec)),
  }
}

export function startWorkout(
  routine: Routine | null,
  exercises: Exercise[],
  workouts: Workout[],
  unit: Unit,
  gymId: string | null,
  spec: StackSpec | null = null,
  now = Date.now(),
): Workout {
  const byId = new Map(exercises.map((e) => [e.id, e]))
  return {
    id: uuid(),
    routineId: routine?.id ?? null,
    name: routine?.name ?? 'Workout',
    gymId,
    startedAt: now,
    finishedAt: null,
    note: '',
    deleted: false,
    items: (routine?.items ?? []).flatMap((i) => {
      const ex = byId.get(i.exerciseId)
      return ex ? [buildItem(ex, pickTarget(i), i.restSec, workouts, unit, null, spec)] : []
    }),
    updatedAt: now,
  }
}

export const pickTarget = (t: Target): Target => ({
  sets: t.sets, repsMin: t.repsMin, repsMax: t.repsMax, weight: t.weight, unit: t.unit, rir: t.rir,
})

/** The matching entry from last time: the same kind of set, in the same place, on the same side. */
export function previous(item: WorkoutItem, group: SetGroup, side: Side, last: WorkoutItem | null): SetEntry | null {
  const alike = (i: WorkoutItem) => i.groups.filter((g) => (isWork(group) ? isWork(g) : g.kind === group.kind))
  const entries = last ? alike(last)[alike(item).findIndex((g) => g.id === group.id)]?.entries : undefined
  return entries?.find((e) => e.side === side) ?? entries?.find((e) => e.side === 'both') ?? entries?.[0] ?? null
}

/** What a newly added exercise aims for. */
export const newTarget = (unit: Unit): Target => ({ sets: 2, repsMin: 6, repsMax: 8, weight: 0, unit, rir: null })

/** A working set's number, or a letter for the other kinds. */
export const setBadge = (item: WorkoutItem, g: SetGroup): string =>
  ({ warmup: 'W', drop: 'D', failure: 'F', work: String(item.groups.filter(isWork).indexOf(g) + 1) })[g.kind]
/** Working sets logged, out of how many. */
export function setsDone(i: WorkoutItem): { done: number; all: number } {
  const work = i.groups.filter(isWork)
  return { done: work.filter(isDone).length, all: work.length }
}
export const itemDone = (i: WorkoutItem): boolean => i.groups.length > 0 && i.groups.every(isDone)

export interface Cursor { itemId: string; groupId: string; side: Side }

/** The next thing to log: the rest of this exercise first, then onward through the list, then back round. */
export function nextUp(w: Workout, from?: string | null): Cursor | null {
  const start = Math.max(0, w.items.findIndex((i) => i.id === from))
  for (let n = 0; n < w.items.length; n++) {
    const item = w.items[(start + n) % w.items.length]
    for (const g of item.groups) {
      const e = g.entries.find((x) => x.doneAt === null)
      if (e) return { itemId: item.id, groupId: g.id, side: e.side }
    }
  }
  return null
}

export function find(w: Workout, c: Cursor | null) {
  const item = c && w.items.find((i) => i.id === c.itemId)
  const group = item && item.groups.find((g) => g.id === c.groupId)
  const entry = group && (group.entries.find((e) => e.side === c.side) ?? group.entries[0])
  return item && group && entry ? { item, group, entry } : null
}

/**
 * Change a weight. Later sets still to do that had the same one follow along, and are returned.
 * Passing those back in keeps to the same sets while a number is typed digit by digit.
 */
export function setLoad(item: WorkoutItem, group: SetGroup, entry: SetEntry, load: Load, following?: SetEntry[]): SetEntry[] {
  const before: Load = { weight: entry.weight, unit: entry.unit, stack: entry.stack }
  const put = (e: SetEntry) => Object.assign(e, { weight: load.weight, unit: load.unit, stack: load.stack && { ...load.stack } })
  put(entry)
  if (entry.doneAt !== null) return []
  if (following) { following.forEach(put); return following }
  const same: SetEntry[] = []
  let passed = false
  for (const g of item.groups) {
    if (g === group || g.id === group.id) passed = true
    if (!passed || (g.kind === 'warmup') !== (group.kind === 'warmup')) continue
    for (const e of g.entries) if (e !== entry && e.doneAt === null && sameLoad(e, before)) same.push(e)
  }
  same.forEach(put)
  return same
}

export function setSides(item: WorkoutItem, unilateral: boolean) {
  for (const g of item.groups) {
    if (hasDone(g) || (g.entries.length === 2) === unilateral) continue
    const e = g.entries[0]
    g.entries = unilateral ? [{ ...e, side: 'left' }, { ...e, side: 'right' }] : [{ ...e, side: 'both' }]
  }
}

export function addSet(item: WorkoutItem, unilateral: boolean, unit: Unit, rig: Rig | null = null): SetGroup {
  const from = item.groups.filter((g) => g.kind !== 'warmup').at(-1)
  const g = newGroup('work', from, item.target, unilateral, unit, rig)
  item.groups.push(g)
  return g
}

/** Share of the working weight, and reps. */
const WARMUPS = [[0.5, 8], [0.75, 4]]
/**
 * Adds warm-ups before the first set to do, worked out from its weight and rounded to weights you have.
 * A light lift may only have room for one. Once there are some, it adds one more like the last.
 */
export function addWarmups(item: WorkoutItem, unilateral: boolean, unit: Unit, loads: Loader, rig: Rig | null = null): SetGroup[] {
  const work = item.groups.find((g) => g.kind !== 'warmup')
  const prior = item.groups.filter((g) => g.kind === 'warmup').at(-1)
  const make = (from: SetGroup | undefined, share: number, reps?: number) => {
    const g = newGroup('warmup', from, item.target, unilateral, unit, rig)
    for (const e of g.entries) {
      if (reps) e.reps = reps
      if (share === 1) continue
      if (e.stack && rig) {
        const plates = Math.max(1, Math.round(e.stack.plates * share))
        Object.assign(e, stackLoad({ ...e.stack, plates, addon: false }, rig.spec))
      } else e.weight = loads.snap(e.weight * share)
    }
    return g
  }
  let out: SetGroup[] = []
  if (prior) out = [make(prior, 1)]
  else {
    let below = 0
    const full = make(work, 1).entries[0].weight
    for (const [share, reps] of WARMUPS) {
      const g = make(work, share, reps)
      const { weight } = g.entries[0]
      if (weight <= below || weight >= full) continue
      below = weight
      out.push(g)
    }
    if (!out.length) out = [make(work, 1, WARMUPS[1][1])]
  }
  const at = item.groups.findIndex((x) => !hasDone(x) && x.kind !== 'warmup')
  item.groups.splice(at < 0 ? item.groups.length : at, 0, ...out)
  return out
}

/**
 * Replace an exercise. Sets already logged stay with the original,
 * and the new exercise takes over what is left.
 */
export function swapItem(
  w: Workout,
  itemId: string,
  ex: Exercise,
  workouts: Workout[],
  unit: Unit,
  spec: StackSpec | null = null,
): WorkoutItem | null {
  const at = w.items.findIndex((i) => i.id === itemId)
  if (at < 0) return null
  const old = w.items[at]
  const original = old.swappedFrom ?? old.exerciseId
  const done = old.groups.filter(hasDone)
  const left = done.length ? old.groups.filter((g) => isWork(g) && !hasDone(g)).length : old.target.sets
  // The old weight means nothing on a different exercise, so only its own history fills it in.
  const target: Target = { ...old.target, sets: Math.max(1, left), weight: 0, unit }
  const item = buildItem(ex, target, old.restSec, workouts, unit, original === ex.id ? null : original, spec)
  if (!done.length) w.items.splice(at, 1, item)
  else {
    // A half-finished left/right set keeps the side that was logged.
    old.groups = done.map((g) => ({ ...g, entries: g.entries.filter((e) => e.doneAt !== null) }))
    w.items.splice(at + 1, 0, item)
  }
  return item
}

/** Change to a different routine mid-workout, keeping everything already logged. */
export function swapRoutine(
  w: Workout,
  routine: Routine,
  exercises: Exercise[],
  workouts: Workout[],
  unit: Unit,
  spec: StackSpec | null = null,
) {
  const kept = logged(w).items
  const keptIds = new Set(kept.map((i) => i.exerciseId))
  const fresh = startWorkout(routine, exercises, workouts, unit, w.gymId, spec)
  w.items = [...kept, ...fresh.items.filter((i) => !keptIds.has(i.exerciseId))]
  w.routineId = routine.id
  w.name = routine.name
}

/** A routine and the B versions that take turns with it. */
export function slots(routines: Routine[]): Routine[][] {
  const ids = new Set(routines.map((r) => r.id))
  const isB = (r: Routine) => r.alternateOf !== null && r.alternateOf !== r.id && ids.has(r.alternateOf)
  return routines.filter((r) => !isB(r)).map((r) => [r, ...routines.filter((b) => b.alternateOf === r.id && b !== r)])
}

/** Of routines that take turns, the one done longest ago. */
export function due(slot: Routine[], workouts: Workout[]): Routine {
  const age = (r: Routine) => { const i = workouts.findIndex((w) => w.routineId === r.id); return i < 0 ? Infinity : i }
  return slot.reduce((best, r) => (age(r) > age(best) ? r : best))
}

/** The slot after the last one done, and inside it the version done longest ago. `workouts` is newest first. */
export function nextInRotation(routines: Routine[], workouts: Workout[]): Routine | null {
  const all = slots(routines)
  if (!all.length) return null
  const last = workouts.find((w) => all.some((s) => s.some((r) => r.id === w.routineId)))
  const at = all.findIndex((s) => s.some((r) => r.id === last?.routineId))
  return due(all[(at + 1) % all.length], workouts)
}

/** When the last set was logged, or when the workout started if there are none. */
export const lastActivity = (w: Workout): number =>
  Math.max(w.startedAt, ...w.items.flatMap((i) => i.groups.flatMap((g) => g.entries.map((e) => e.doneAt ?? 0))))

/** Only what was actually done. */
export function logged(w: Workout): Workout {
  const items = w.items
    .map((i) => ({
      ...i,
      groups: i.groups
        .map((g) => ({ ...g, entries: g.entries.filter((e) => e.doneAt !== null) }))
        .filter((g) => g.entries.length),
    }))
    .filter((i) => i.groups.length)
  return { ...w, items }
}

export interface Goal {
  load: Load
  reps: number
  /** Time for more weight, rather than one more rep. */
  heavier: boolean
}

/**
 * What to aim for on one set, from the matching set last time. Double progression:
 * every working set at the top of the range means more weight, otherwise one more rep.
 */
export function goalFor(
  item: WorkoutItem,
  group: SetGroup,
  side: Side,
  last: WorkoutItem | null,
  ex: Exercise,
  loads: Loader,
  unit: Unit,
  rig: Rig | null = null,
): Goal | null {
  const was = previous(item, group, side, last)
  if (!last || !was || !isWork(group)) return null
  const { sets, repsMin, repsMax } = item.target
  const load = asEntered(was, unit, rig)
  const work = last.groups.filter(isWork)
  const top = work.length >= sets && work.every((g) => g.entries.every((e) => e.reps >= repsMax))
  if (!top) return { load, reps: was.reps < repsMax ? was.reps + 1 : was.reps, heavier: false }
  const next = nextLoad(load, loads, rig?.spec ?? null)
  // With nothing added, or nothing heavier to move to, reps may pass the top of the range.
  if ((ex.equipment === 'bodyweight' && was.weight === 0) || next.weight <= load.weight) return { load, reps: was.reps + 1, heavier: false }
  return { load: next, reps: repsMin, heavier: true }
}

/** Sets this set to its goal. More weight carries on to the later sets that had the same one. */
export function useGoal(item: WorkoutItem, group: SetGroup, entry: SetEntry, goal: Goal) {
  const same = setLoad(item, group, entry, goal.load)
  for (const e of goal.heavier ? [entry, ...same] : [entry]) e.reps = goal.reps
}

export interface RoutineChanges { items: RoutineItem[]; swaps: number; sets: number; added: number }
/** What the routine would become if it kept today's swaps, extra sets and extra exercises. null if nothing differs. */
export function changesToKeep(routine: Routine, w: Workout): RoutineChanges | null {
  const count = (i: WorkoutItem) => i.groups.filter((g) => isWork(g) && hasDone(g)).length
  const done = w.items.filter(count)
  const planned = new Set(routine.items.map((i) => i.exerciseId))
  const out: RoutineChanges = { items: [], swaps: 0, sets: 0, added: 0 }
  const used = new Set<WorkoutItem>()
  for (const slot of routine.items) {
    const same = done.find((i) => i.exerciseId === slot.exerciseId && !used.has(i))
    // Swapped halfway, with sets logged on both: the planned exercise stays.
    const swapped = same ? undefined : done.find((i) => i.swappedFrom === slot.exerciseId && !planned.has(i.exerciseId) && !used.has(i))
    const now = same ?? swapped
    if (!now) { out.items.push({ ...slot }); continue }
    used.add(now)
    const extra = Math.max(0, count(now) - slot.sets)
    if (swapped) out.swaps++
    out.sets += extra
    // A planned weight means nothing on a different exercise.
    out.items.push({ ...slot, sets: slot.sets + extra, ...(swapped ? { exerciseId: now.exerciseId, weight: 0 } : {}) })
  }
  for (const i of done) {
    if (used.has(i) || i.swappedFrom || planned.has(i.exerciseId)) continue
    out.added++
    out.items.push({ ...pickTarget(i.target), id: uuid(), exerciseId: i.exerciseId, restSec: i.restSec, sets: count(i) })
  }
  return out.swaps + out.sets + out.added ? out : null
}
