import { expect, type Page } from '@playwright/test'
import type { Exercise, Routine, SetEntry, Workout } from '../src/types'

export const DAY = 86_400_000

/** Reads a whole table straight from IndexedDB, so tests check what was really saved. */
export const table = <T>(page: Page, name: string) =>
  page.evaluate(async (t) => {
    const db = await new Promise<IDBDatabase>((ok) => { const q = indexedDB.open('chalk'); q.onsuccess = () => ok(q.result) })
    const rows = await new Promise((ok) => { const q = db.transaction(t).objectStore(t).getAll(); q.onsuccess = () => ok(q.result) })
    db.close()
    return rows
  }, name) as Promise<T[]>

export const activeWorkout = async (page: Page) =>
  (await table<Workout>(page, 'local')).find((v) => v && typeof v === 'object' && 'items' in v)

export const loggedSets = (w?: Workout) =>
  (w?.items ?? []).flatMap((i) => i.groups.flatMap((g) => g.entries.filter((e) => e.doneAt !== null)))

/** Writes made-up finished workouts, then reloads so the app picks them up. */
export async function addWorkouts(page: Page, workouts: Workout[]) {
  await page.evaluate(async (rows) => {
    const db = await new Promise<IDBDatabase>((ok) => { const q = indexedDB.open('chalk'); q.onsuccess = () => ok(q.result) })
    const tx = db.transaction('workouts', 'readwrite')
    for (const r of rows) tx.objectStore('workouts').put(r)
    await new Promise((ok) => { tx.oncomplete = ok })
    db.close()
  }, workouts)
  await page.reload()
}

let n = 0
export const id = () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`

export const set = (weight: number, reps: number, side: SetEntry['side'] = 'both'): SetEntry =>
  ({ side, weight, unit: 'lb', stack: null, reps, rir: null, doneAt: 1 })

/** One finished workout with one exercise. Each inner list is one set. */
export async function pastWorkout(page: Page, routine: string, exercise: string, daysAgo: number, sets: SetEntry[][]): Promise<Workout> {
  const ex = (await table<Exercise>(page, 'exercises')).find((e) => e.name === exercise)!
  const r = (await table<Routine>(page, 'routines')).find((x) => x.name === routine)!
  const at = Date.now() - daysAgo * DAY
  return {
    id: id(), updatedAt: at, deleted: false, routineId: r.id, name: r.name, gymId: null, startedAt: at, finishedAt: at + 3_000_000, note: '',
    items: [{
      id: id(), exerciseId: ex.id, swappedFrom: null, restSec: 90,
      target: { sets: 2, repsMin: 6, repsMax: 8, weight: 0, unit: 'lb', rir: null },
      groups: sets.map((entries) => ({ id: id(), kind: 'work', entries: entries.map((e) => ({ ...e, doneAt: at })) })),
    }],
  }
}

/** Taps Log and waits until the set is really on disk. */
export async function logSet(page: Page, name: RegExp | string = /^Log (set|left|right|warm)/) {
  const before = loggedSets(await activeWorkout(page)).length
  await page.getByRole('button', { name }).click()
  await expect.poll(async () => loggedSets(await activeWorkout(page)).length).toBeGreaterThan(before)
  // A second tap within half a second counts as an accident.
  await page.waitForTimeout(500)
}

/** The weight or reps of a set, tapped to change it with the number pad. */
export const cell = (page: Page, which: 'weight' | 'reps', set = 'Set 1') =>
  page.getByRole('button', { name: new RegExp(`^${set} ${which}`) })

/** Taps digits on the number pad. */
export async function pad(page: Page, keys: string) {
  for (const k of keys) {
    await page.getByRole('group', { name: /^Number pad/ }).getByRole('button', { name: k === '.' ? 'Decimal point' : k, exact: true }).click()
  }
}

/** Opens one exercise of a workout in progress from the list. */
export async function open(page: Page, name: RegExp) {
  await page.getByRole('button', { name: /^\d of \d+$/ }).click()
  await page.getByRole('dialog').getByRole('button', { name }).click()
}

export async function start(page: Page, routine: string) {
  await page.goto('/')
  await page.getByRole('list', { name: 'Routines' }).getByRole('button', { name: new RegExp(`^${routine}`) }).click()
  await page.getByRole('button', { name: `Start ${routine}` }).click()
}
