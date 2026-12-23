// The rules of a workout in progress. Pure functions on plain data, so they can be tested alone.
import { uuid } from './ids'
import { convert, fmt, type Loader } from './units'
import { nextLoad, rigFor, sameLoad, stackLoad, toPlain, toStack, type Rig } from './stack'
import type { Exercise, Load, Routine, SetEntry, SetGroup, Side, StackSpec, Target, Unit, Workout, WorkoutItem } from '../types'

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

function entryFor(side: Side, from: SetGroup | undefined, target: Target, unit: Unit, rig: Rig | null): SetEntry {
  let src: SetEntry | undefined
  if (from) {
    src = from.entries.find((e) => e.side === side) ?? from.entries.find((e) => e.side === 'both')
    // One side stands in for the other; the lighter one stands in for both.
    src ??= [...from.entries].sort((a, b) => convert(a.weight, a.unit, 'kg') - convert(b.weight, b.unit, 'kg'))[0]
  }
  const old: Load = src ?? { weight: target.weight, unit: target.unit, stack: null }
  let load = toPlain(old, unit)
  if (rig && old.stack) load = stackLoad({ ...old.stack, plates: Math.min(old.stack.plates, rig.spec.plates) }, rig.spec)
  else if (rig) load = toStack(old.weight, old.unit, rig.setup, rig.spec)
  return {
    side,
    ...load,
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

/** Change a weight. Later sets still to do that had the same one follow along. */
export function setLoad(item: WorkoutItem, group: SetGroup, entry: SetEntry, load: Load) {
  const before: Load = { weight: entry.weight, unit: entry.unit, stack: entry.stack }
  const put = (e: SetEntry) => Object.assign(e, { weight: load.weight, unit: load.unit, stack: load.stack && { ...load.stack } })
  put(entry)
  if (entry.doneAt !== null) return
  let passed = false
  for (const g of item.groups) {
    if (g === group || g.id === group.id) passed = true
    if (!passed || (g.kind === 'warmup') !== (group.kind === 'warmup')) continue
    for (const e of g.entries) if (e.doneAt === null && sameLoad(e, before)) put(e)
  }
}

export function setSides(item: WorkoutItem, unilateral: boolean) {
  for (const g of item.groups) {
    if (hasDone(g) || (g.entries.length === 2) === unilateral) continue
    const e = g.entries[0]
    g.entries = unilateral ? [{ ...e, side: 'left' }, { ...e, side: 'right' }] : [{ ...e, side: 'both' }]
  }
}

export function addSet(
  item: WorkoutItem,
  unilateral: boolean,
  unit: Unit,
  loads: Loader,
  kind: 'work' | 'warmup' = 'work',
  rig: Rig | null = null,
): SetGroup {
  if (kind === 'work') {
    const from = item.groups.filter((g) => g.kind !== 'warmup').at(-1)
    const g = newGroup('work', from, item.target, unilateral, unit, rig)
    item.groups.push(g)
    return g
  }
  const work = item.groups.find((g) => g.kind !== 'warmup')
  const g = newGroup('warmup', work, item.target, unilateral, unit, rig)
  for (const e of g.entries) {
    if (e.stack && rig) {
      const plates = Math.max(1, Math.round(e.stack.plates / 2))
      Object.assign(e, stackLoad({ ...e.stack, plates, addon: false }, rig.spec))
    } else e.weight = loads.snap(e.weight * 0.5)
  }
  const at = item.groups.findIndex((x) => !hasDone(x) && x.kind !== 'warmup')
  item.groups.splice(at < 0 ? item.groups.length : at, 0, g)
  return g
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

/** The slot after the last one done, and inside it the version done longest ago. `workouts` is newest first. */
export function nextInRotation(routines: Routine[], workouts: Workout[]): Routine | null {
  const all = slots(routines)
  if (!all.length) return null
  const last = workouts.find((w) => all.some((s) => s.some((r) => r.id === w.routineId)))
  const at = all.findIndex((s) => s.some((r) => r.id === last?.routineId))
  const age = (r: Routine) => { const i = workouts.findIndex((w) => w.routineId === r.id); return i < 0 ? Infinity : i }
  return all[(at + 1) % all.length].reduce((best, r) => (age(r) > age(best) ? r : best))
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

export interface Suggestion {
  kind: 'weight' | 'reps' | 'repeat'
  /** Reps may pass the top of the range, because there is no heavier weight to move to. */
  open?: boolean
  text: string
}

/**
 * Double progression. Every working set at the top of the range: add weight.
 * Otherwise: one more rep. Less in reserve than planned: repeat it first.
 */
export function suggest(
  last: WorkoutItem | null,
  target: Target,
  ex: Exercise,
  loads: Loader,
  unit: Unit,
  spec: StackSpec | null = null,
  todo?: SetGroup[],
): Suggestion | null {
  const work = last?.groups.filter(isWork) ?? []
  if (!work.length) return null
  const entries = work.flatMap((g) => g.entries)
  const top = work.length >= target.sets && entries.every((e) => e.reps >= target.repsMax)
  const bodyweight = ex.equipment === 'bodyweight' && entries.every((e) => e.weight === 0)
  if (bodyweight) return { kind: 'reps', open: true, text: 'One more rep than last time' }
  if (!top) return { kind: 'reps', text: 'Same weight, one more rep' }
  const rirs = entries.flatMap((e) => (e.rir === null ? [] : [e.rir]))
  if (target.rir !== null && rirs.length && Math.min(...rirs) < target.rir) {
    return { kind: 'repeat', text: `Repeat it with ${target.rir} in reserve` }
  }
  // Worded from the sets about to be done, which may be entered differently than last time.
  const now: Load[] = (todo?.filter(isWork).flatMap((g) => g.entries) ?? entries).map((e) => (e.stack && spec ? e : toPlain(e, unit)))
  const from = now.reduce((a, b) => (convert(b.weight, b.unit, 'kg') > convert(a.weight, a.unit, 'kg') ? b : a))
  const to = nextLoad(from, loads, spec)
  if (to.weight <= from.weight) return { kind: 'reps', open: true, text: 'Already at the heaviest setting. One more rep' }
  const what = `${to.stack ? `plate ${to.stack.plates}, ` : ''}${fmt(convert(to.weight, to.unit, unit), 1)} ${unit}`
  const step = now.every((l) => sameLoad(l, from)) ? `Go up to ${what}` : 'Go up one step'
  return { kind: 'weight', text: `${step}, back to ${target.repsMin} ${target.repsMin === 1 ? 'rep' : 'reps'}` }
}

export function applySuggestion(item: WorkoutItem, s: Suggestion, loads: Loader, spec: StackSpec | null = null) {
  for (const g of item.groups) {
    if (!isWork(g)) continue
    for (const e of g.entries) {
      if (e.doneAt !== null) continue
      if (s.kind === 'weight') {
        Object.assign(e, nextLoad(e, loads, spec))
        e.reps = item.target.repsMin
      } else if (s.kind === 'reps') {
        e.reps = s.open ? e.reps + 1 : Math.max(e.reps, Math.min(e.reps + 1, item.target.repsMax))
      }
    }
  }
}

