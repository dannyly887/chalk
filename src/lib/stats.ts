import { plural } from './format'
import { convert, fmt } from './units'
import { dumbbellsFor } from './seed'
import { due, isWork, lastSession, slots } from './session'
import type { Exercise, Load, Muscle, Routine, SetEntry, SetGroup, Side, Unit, Workout, WorkoutItem } from '../types'

export const SIDES: Side[] = ['both', 'left', 'right']

/** Who is lifting: what the sums need to know beyond the numbers in a set. */
export interface Lifter {
  exercise(id: string): Exercise | undefined
  /** Body weight around that time. null if it was never logged. */
  body(t: number): Pick<Load, 'weight' | 'unit'> | null
}

/** Pull-ups and dips lift the whole body. Push-ups and ab work only lift part of it, so they are left alone. */
export const liftsBody = (ex: Exercise | undefined): boolean =>
  ex?.equipment === 'bodyweight' && ex.muscle !== 'chest' && ex.muscle !== 'core'

/** The entered weight, plus your body where that is lifted too. null if body weight is needed but was never logged. */
function lifted(e: SetEntry, unit: Unit, ex: Exercise | undefined, lifter: Lifter): number | null {
  const weight = convert(e.weight, e.unit, unit)
  if (!liftsBody(ex)) return weight
  const body = lifter.body(e.doneAt ?? Date.now())
  return body && weight + convert(body.weight, body.unit, unit)
}

const LEGS: Muscle[] = ['quads', 'hamstrings', 'glutes', 'adductors', 'calves']
/** Dumbbells moved by one entry. One arm at a time uses one; one leg at a time can still use both hands. */
export function dumbbells(ex: Exercise | undefined, side: Side): 1 | 2 {
  if (ex?.equipment !== 'dumbbell') return 1
  return side !== 'both' && !LEGS.includes(ex.muscle) ? 1 : dumbbellsFor(ex)
}

const volumeOf = (e: SetEntry, unit: Unit, ex: Exercise | undefined, lifter: Lifter): number =>
  (lifted(e, unit, ex, lifter) ?? convert(e.weight, e.unit, unit)) * dumbbells(ex, e.side) * e.reps

const maxOf = (e: SetEntry, unit: Unit, ex: Exercise | undefined, lifter: Lifter): number =>
  oneRepMax(lifted(e, unit, ex, lifter) ?? 0, e.reps)

/** Epley estimate. Past 12 reps it stops meaning much, so those sets are skipped. */
export function oneRepMax(weight: number, reps: number): number {
  if (reps < 1 || reps > 12 || weight <= 0) return 0
  return reps === 1 ? weight : weight * (1 + reps / 30)
}

export interface Logged { workout: Workout; group: SetGroup; entry: SetEntry }

/** Every logged working entry of an exercise. Drop sets only count toward volume, so they are left out unless asked for. */
export function entriesOf(exerciseId: string, workouts: Workout[], drops = false): Logged[] {
  const out: Logged[] = []
  for (const workout of workouts)
    for (const item of workout.items)
      if (item.exerciseId === exerciseId)
        for (const group of item.groups)
          if (isWork(group) || (drops && group.kind === 'drop'))
            for (const entry of group.entries) if (entry.doneAt !== null) out.push({ workout, group, entry })
  return out
}

export interface PersonalRecord { label: string; value: number; set: SetEntry | null; at: number }
export interface SideRecords { side: Side; records: PersonalRecord[] }

export function recordsFor(exerciseId: string, workouts: Workout[], unit: Unit, lifter: Lifter): SideRecords[] {
  const ex = lifter.exercise(exerciseId)
  const all = entriesOf(exerciseId, workouts)
  const volume = seriesFor(exerciseId, workouts, 'volume', unit, lifter)
  return SIDES.flatMap((side) => {
    const list = all.filter((l) => l.entry.side === side)
    if (!list.length) return []
    const best = (label: string, score: (e: SetEntry) => number, tie: (e: SetEntry) => number): PersonalRecord | null => {
      // Equal scores: the better tiebreak wins, then the earlier day, because that is when it was set.
      const beats = (a: SetEntry, b: SetEntry) => {
        const ahead = score(a) - score(b)
        if (Math.abs(ahead) > 1e-6) return ahead > 0
        return tie(a) === tie(b) ? (a.doneAt ?? 0) < (b.doneAt ?? 0) : tie(a) > tie(b)
      }
      let top: Logged | undefined
      for (const l of list) if (score(l.entry) > 0 && (!top || beats(l.entry, top.entry))) top = l
      return top ? { label, value: score(top.entry), set: top.entry, at: top.workout.startedAt } : null
    }
    const w = (e: SetEntry) => convert(e.weight, e.unit, unit)
    const day = volume.find((s) => s.side === side)?.points.reduce((a, b) => (b.v > a.v ? b : a))
    const records = [
      best('Heaviest', w, (e) => e.reps),
      best('Est. 1-rep max', (e) => maxOf(e, unit, ex, lifter), w),
      best('Most reps', (e) => e.reps, w),
      day ? { label: 'Session volume', value: day.v, set: null, at: day.t } : null,
    ].filter((r): r is PersonalRecord => r !== null)
    return [{ side, records }]
  })
}

/** What a just-logged set beat, compared with the same side only. null on the first ever session. */
export function newRecord(entry: SetEntry, before: SetEntry[], ex: Exercise | undefined, lifter: Lifter): string | null {
  const past = before.filter((e) => e.side === entry.side)
  if (!past.length) return null
  const kg = (e: SetEntry) => convert(e.weight, e.unit, 'kg')
  if (entry.weight > 0 && kg(entry) > Math.max(...past.map(kg)) + 1e-6) return 'Heaviest yet'
  const max = (e: SetEntry) => maxOf(e, 'kg', ex, lifter)
  const orm = max(entry)
  if (orm > 0 && orm > Math.max(...past.map(max)) + 1e-6) return 'Best est. 1-rep max'
  if (entry.reps > Math.max(...past.map((e) => e.reps)) && past.every((e) => e.weight === 0) && entry.weight === 0) return 'Most reps yet'
  return null
}

/** The sets of one exercise in `w` that beat everything before them, and how. `past` holds earlier sessions only. */
export function recordMarks(exerciseId: string, w: Workout, past: SetEntry[], lifter: Lifter): Map<SetEntry, string> {
  const marks = new Map<SetEntry, string>()
  // Only an earlier session can be beaten. In the first one, everything would be a record.
  const known = new Set(past.map((e) => e.side))
  const before = [...past]
  for (const { entry } of entriesOf(exerciseId, [w])) {
    const beaten = known.has(entry.side) && newRecord(entry, before, lifter.exercise(exerciseId), lifter)
    if (beaten) marks.set(entry, beaten)
    before.push(entry)
  }
  return marks
}

/** How one exercise went against its session before: the heaviest set first, then total reps. null if they can't be compared. */
export function sinceLast(now: WorkoutItem, last: WorkoutItem, unit: Unit): { dir: -1 | 0 | 1; text: string } | null {
  const done = (i: WorkoutItem) => i.groups.filter(isWork).flatMap((g) => g.entries).filter((e) => e.doneAt !== null)
  const sides = (es: SetEntry[]) => SIDES.filter((s) => es.some((e) => e.side === s)).join()
  const [a, b] = [done(now), done(last)]
  // Both arms together one day and one at a time the next are different lifts.
  if (!a.length || sides(a) !== sides(b)) return null
  const top = (es: SetEntry[]) => Math.max(...es.map((e) => convert(e.weight, e.unit, unit)))
  const heavier = top(a) - top(b)
  // Closer than this is only lb and kg rounding.
  if (Math.abs(heavier) > 0.2) {
    return { dir: heavier > 0 ? 1 : -1, text: `${fmt(Math.abs(heavier), 1)} ${unit} ${heavier > 0 ? 'heavier' : 'lighter'}` }
  }
  const count = (i: WorkoutItem) => i.groups.filter((g) => isWork(g) && g.entries.some((e) => e.doneAt !== null)).length
  const sets = count(now) - count(last)
  if (sets) return { dir: sets > 0 ? 1 : -1, text: plural(Math.abs(sets), `${sets > 0 ? 'more' : 'fewer'} set`) }
  const reps = (es: SetEntry[]) => es.reduce((n, e) => n + e.reps, 0)
  const more = reps(a) - reps(b)
  if (!more) return { dir: 0, text: 'Same' }
  return { dir: more > 0 ? 1 : -1, text: `${plural(Math.abs(more), `${more > 0 ? 'more' : 'fewer'} rep`)}` }
}

/** Every record set in a workout. `earlier` is the workouts before it, newest first. */
export const workoutMarks = (w: Workout, earlier: Workout[], lifter: Lifter): Map<SetEntry, string> =>
  new Map([...new Set(w.items.map((i) => i.exerciseId))].flatMap((id) =>
    [...recordMarks(id, w, entriesOf(id, earlier).map((l) => l.entry), lifter)]))

export interface Change { item: WorkoutItem; dir: -1 | 0 | 1; text: string; on: number }
/** Each exercise in a workout against the last time it was done before. */
export const workoutChanges = (w: Workout, earlier: Workout[], unit: Unit): Change[] =>
  w.items.flatMap((item) => {
    const last = lastSession(item.exerciseId, earlier)
    const change = last && sinceLast(item, last.item, unit)
    return change ? [{ ...change, item, on: last.workout.startedAt }] : []
  })
/** "2 up, 1 down, 4 the same" */
export function tallyOf(changes: Change[]): string {
  const n = (dir: number) => changes.filter((c) => c.dir === dir).length
  return [n(1) && `${n(1)} up`, n(-1) && `${n(-1)} down`, n(0) && `${n(0)} the same`].filter(Boolean).join(', ')
}

export interface RecentRecord { exerciseId: string; side: Side; record: PersonalRecord }
/** The newest record of each exercise, latest first. A first session doesn't count: it had nothing to beat. */
export function recentRecords(workouts: Workout[], unit: Unit, lifter: Lifter, limit: number): RecentRecord[] {
  const first = new Map<string, number>()
  for (const w of workouts) for (const i of w.items) first.set(i.exerciseId, Math.min(w.startedAt, first.get(i.exerciseId) ?? Infinity))
  return [...first].flatMap(([exerciseId, since]) => {
    const all = recordsFor(exerciseId, workouts, unit, lifter).flatMap(({ side, records }) =>
      records.filter((r) => r.set && r.at > since).map((record) => ({ exerciseId, side, record })))
    return all.length ? [all.reduce((a, b) => (b.record.at > a.record.at ? b : a))] : []
  }).sort((a, b) => b.record.at - a.record.at).slice(0, limit)
}

/** Lifts done since `since` with no new best in three sessions or more, longest first. */
export function stuckLifts(workouts: Workout[], unit: Unit, lifter: Lifter, since: number): { exerciseId: string; sessions: number }[] {
  const recent = workouts.filter((w) => w.startedAt >= since)
  return [...new Set(recent.flatMap((w) => w.items.map((i) => i.exerciseId)))].flatMap((exerciseId) => {
    const series = (m: Metric) => seriesFor(exerciseId, workouts, m, unit, lifter)
    // Reps tell the story only when no weight is involved. Weighted pull-ups need a body weight to judge.
    const lines = series('orm').length || series('weight').length ? series('orm') : series('reps')
    const latest = Math.max(...lines.map((s) => s.points[s.points.length - 1].t))
    const counts = lines.filter((s) => s.points[s.points.length - 1].t === latest).map(({ points }) => {
      const best = Math.max(...points.map((p) => p.v))
      return points.length - 1 - points.findIndex((p) => p.v > best - 1e-6)
    })
    // One side getting stronger is progress.
    const sessions = Math.min(...counts)
    return counts.length && sessions >= 3 ? [{ exerciseId, sessions }] : []
  }).sort((a, b) => b.sessions - a.sessions)
}

export type Metric = 'orm' | 'weight' | 'reps' | 'volume'
export interface Point { t: number; v: number }

/** One point per workout and side. */
export function seriesFor(
  exerciseId: string,
  workouts: Workout[],
  metric: Metric,
  unit: Unit,
  lifter: Lifter,
): { side: Side; points: Point[] }[] {
  const ex = lifter.exercise(exerciseId)
  const all = entriesOf(exerciseId, workouts, metric === 'volume')
  return SIDES.flatMap((side) => {
    const byDay = new Map<Workout, number>()
    for (const { workout, entry } of all) {
      if (entry.side !== side) continue
      const w = convert(entry.weight, entry.unit, unit)
      const prev = byDay.get(workout) ?? 0
      if (metric === 'volume') byDay.set(workout, prev + volumeOf(entry, unit, ex, lifter))
      else byDay.set(workout, Math.max(prev, metric === 'orm' ? maxOf(entry, unit, ex, lifter) : metric === 'weight' ? w : entry.reps))
    }
    const points = [...byDay].map(([w, v]) => ({ t: w.startedAt, v })).filter((p) => p.v > 0).sort((a, b) => a.t - b.t)
    return points.length ? [{ side, points }] : []
  })
}

/** Monday 00:00 local time of the week holding `t`. */
export function weekStart(t: number): number {
  const d = new Date(t)
  d.setHours(0, 0, 0, 0)
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7))
  return d.getTime()
}
export function shiftWeek(start: number, weeks: number): number {
  const d = new Date(start)
  d.setDate(d.getDate() + weeks * 7)
  return d.getTime()
}

const add = (to: Map<Muscle, number>, m: Muscle | undefined, n: number) => { if (m && n) to.set(m, (to.get(m) ?? 0) + n) }

/** Working sets per main muscle. A left and right pair is one set. */
export function weeklySets(start: number, workouts: Workout[], exercises: Exercise[]): Map<Muscle, number> {
  const end = shiftWeek(start, 1)
  const muscle = new Map(exercises.map((e) => [e.id, e.muscle]))
  const out = new Map<Muscle, number>()
  for (const w of workouts) {
    if (w.startedAt < start || w.startedAt >= end) continue
    for (const i of w.items) {
      const m = muscle.get(i.exerciseId)
      const n = i.groups.filter((g) => isWork(g) && g.entries.some((e) => e.doneAt !== null)).length
      add(out, m, n)
    }
  }
  return out
}

/** Sets per main muscle in one round of the routines. Of an A and a B, it takes the one done that week, or else the one due. */
export function plannedSets(start: number, routines: Routine[], workouts: Workout[], exercises: Exercise[]): Map<Muscle, number> {
  const end = shiftWeek(start, 1)
  const muscle = new Map(exercises.map((e) => [e.id, e.muscle]))
  const done = new Set(workouts.filter((w) => w.startedAt >= start && w.startedAt < end).map((w) => w.routineId))
  const out = new Map<Muscle, number>()
  for (const slot of slots(routines))
    for (const i of (slot.find((r) => done.has(r.id)) ?? due(slot, workouts)).items) add(out, muscle.get(i.exerciseId), i.sets)
  return out
}

export function summary(w: Workout, unit: Unit, lifter: Lifter): { sets: number; volume: number } {
  let sets = 0
  let volume = 0
  for (const i of w.items)
    for (const g of i.groups) {
      const done = g.entries.filter((e) => e.doneAt !== null)
      if (g.kind === 'warmup' || !done.length) continue
      if (isWork(g)) sets++
      volume += done.reduce((s, e) => s + volumeOf(e, unit, lifter.exercise(i.exerciseId), lifter), 0)
    }
  return { sets, volume }
}
