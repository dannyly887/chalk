import { computed, reactive, watch } from 'vue'
import { storage, StorageBusy, type Data, type TableName, type Tables } from './storage'
import {
  defaultSettings,
  type BodyWeight, type Exercise, type Food, type FoodEntry, type Gym, type Rest, type Routine, type Serving, type Settings, type Workout,
} from './types'
import { makeBackup } from './lib/backup'
import { dayKey, dayTime, plural } from './lib/format'
import type { Amount } from './lib/food'
import { namedUuid, uuid } from './lib/ids'
import { reform, toPlain } from './lib/stack'
import { loader } from './lib/units'
import type { Lifter } from './lib/stats'
import { lastActivity, logged, nextInRotation } from './lib/session'

export interface Toast { text: string; action?: string; run?: () => void; id: number }

export const state = reactive({
  ready: false,
  error: '',
  /** Includes deleted ones, because old workouts still need their names. */
  exercises: [] as Exercise[],
  routines: [] as Routine[],
  /** Finished workouts, newest first. */
  workouts: [] as Workout[],
  gyms: [] as Gym[],
  bodyweights: [] as BodyWeight[],
  foods: [] as Food[],
  /** Everything eaten, oldest first. */
  diary: [] as FoodEntry[],
  settings: defaultSettings() as Settings,
  active: null as Workout | null,
  rest: null as Rest | null,
  lastExportAt: null as number | null,
  toast: null as Toast | null,
})

export const unit = computed(() => state.settings.unit)
export const step = computed(() => state.settings.step[state.settings.unit])
export const liveExercises = computed(() => state.exercises.filter((e) => !e.deleted).sort((a, b) => a.name.localeCompare(b.name)))
const exerciseMap = computed(() => new Map(state.exercises.map((e) => [e.id, e])))
export const exercise = (id: string): Exercise | undefined => exerciseMap.value.get(id)
export const exerciseName = (id: string): string => exercise(id)?.name ?? 'Unknown exercise'
export const gym = computed(() => state.gyms.find((g) => g.id === state.settings.gymId) ?? state.gyms[0] ?? null)
export const gymHas = (e: Exercise | undefined, g: Gym | null | undefined = gym.value): boolean =>
  !e || !g || e.equipment === 'bodyweight' || g.equipment.includes(e.equipment)

export const lifter: Lifter = {
  exercise,
  body: (t) => state.bodyweights.filter((b) => b.day <= dayKey(t)).at(-1) ?? state.bodyweights[0] ?? null,
}

/** How weight goes up and down for an exercise at the current gym. */
export const loadsFor = (e: Exercise | undefined, g: Gym | null | undefined = gym.value) =>
  loader(step.value, unit.value, e?.equipment === 'dumbbell' ? g?.dumbbells : null)

export const spec = computed(() => gym.value?.stack ?? null)

let toastId = 0
let toastTimer = 0
export function toast(text: string, action?: string, run?: () => void, ms = action ? 6000 : 3500) {
  window.clearTimeout(toastTimer)
  state.toast = { text, action, run, id: ++toastId }
  toastTimer = window.setTimeout(() => { state.toast = null }, ms)
}
export const clearToast = () => { state.toast = null }

// Other open tabs reload when this one writes, so an old copy never overwrites a new one.
const channel = 'BroadcastChannel' in globalThis ? new BroadcastChannel('chalk') : null
async function guard<T>(work: Promise<T>): Promise<T | null> {
  try {
    const out = await work
    channel?.postMessage('changed')
    return out
  } catch (e) {
    console.error(e)
    toast('That could not be saved. Check the free space on your phone.')
    return null
  }
}

type ListTable = Exclude<TableName, 'settings'>
const lists: { [K in ListTable]: () => Tables[K][] } = {
  exercises: () => state.exercises,
  routines: () => state.routines,
  workouts: () => state.workouts,
  gyms: () => state.gyms,
  bodyweights: () => state.bodyweights,
  foods: () => state.foods,
  diary: () => state.diary,
}
function sort() {
  state.routines.sort((a, b) => a.position - b.position)
  state.workouts.sort((a, b) => b.startedAt - a.startedAt)
  state.bodyweights.sort((a, b) => (a.day < b.day ? -1 : 1))
  state.diary.sort((a, b) => a.at - b.at)
}

export async function save<K extends ListTable>(table: K, row: Tables[K]) {
  const list = lists[table]() as Tables[K][]
  const at = list.findIndex((r) => r.id === row.id)
  if (at < 0) list.push(row)
  else if (list[at] !== row) list[at] = row
  sort()
  const saved = await guard(storage.save(table, [row]))
  const now = saved && list.find((r) => r.id === row.id)
  if (now) now.updatedAt = Math.max(now.updatedAt, saved[0].updatedAt)
}

export async function remove(table: ListTable, id: string): Promise<boolean> {
  const list = lists[table]() as { id: string; deleted: boolean }[]
  const at = list.findIndex((r) => r.id === id)
  if (at >= 0) {
    if (table === 'exercises') list[at].deleted = true
    else list.splice(at, 1)
  }
  return (await guard(storage.remove(table, id).then(() => true))) !== null
}
/** Deletes straight away and offers to put it back, instead of asking first. */
export async function removeWithUndo<K extends ListTable>(table: K, row: Tables[K], text: string) {
  const copy: Tables[K] = JSON.parse(JSON.stringify(row))
  if (await remove(table, row.id)) toast(text, 'Undo', () => void save(table, copy), 10_000)
}

export function saveBodyWeight(day: string, weight: number) {
  const id = namedUuid(`bodyweight:${day}`)
  const before = state.bodyweights.find((b) => b.id === id)
  return save('bodyweights', { id, day, weight, unit: unit.value, updatedAt: before?.updatedAt ?? 0, deleted: false })
}

type NewEntry = Pick<FoodEntry, keyof Serving | 'foodId' | 'amount' | 'unit'> & { at?: number }
/** The same time of day, on another day. */
function timeOn(day: string, at: number) {
  const t = new Date(at)
  return new Date(dayTime(day)).setHours(t.getHours(), t.getMinutes(), t.getSeconds(), t.getMilliseconds())
}
/** Adds foods to a day, with one Undo for all of them. Copied foods keep their time of day; others get the time it is now. */
export async function logFoods(day: string, entries: NewEntry[]) {
  const rows = entries.map(({ name, serving, grams, kcal, protein, foodId, amount, unit: by, at }): FoodEntry => ({
    id: uuid(), day, at: timeOn(day, at ?? Date.now()), foodId,
    name, serving, grams, kcal, protein, amount, unit: by, updatedAt: 0, deleted: false,
  }))
  for (const r of rows) await save('diary', r)
  toast(`${rows.length === 1 ? rows[0].name : plural(rows.length, 'food')} logged.`, 'Undo', () => {
    for (const r of rows) void remove('diary', r.id)
  })
}
/** Logs one food. A built-in food becomes one of yours the first time. */
export async function logFood(day: string, food: Food, by: Amount) {
  if (!state.foods.some((f) => f.id === food.id)) await save('foods', { ...food })
  await logFoods(day, [{ ...food, foodId: food.id, ...by }])
}

function fill(data: Data) {
  const live = <T extends { deleted: boolean }>(rows: T[]) => rows.filter((r) => !r.deleted)
  state.exercises = data.exercises
  state.routines = live(data.routines)
  state.workouts = live(data.workouts)
  state.gyms = live(data.gyms)
  state.bodyweights = live(data.bodyweights)
  state.foods = live(data.foods)
  state.diary = live(data.diary)
  state.settings = { ...defaultSettings(), ...data.settings[0] }
  sort()
}

// These save themselves on every change, however small.
const auto = {
  active: { key: () => JSON.stringify(state.active), write: () => storage.setLocal('active', state.active) },
  rest: { key: () => JSON.stringify(state.rest), write: () => storage.setLocal('rest', state.rest) },
  settings: {
    key: () => JSON.stringify({ ...state.settings, updatedAt: 0 }),
    write: async () => {
      const [saved] = await storage.save('settings', [state.settings])
      state.settings.updatedAt = Math.max(state.settings.updatedAt, saved.updatedAt)
    },
  },
}
type Auto = keyof typeof auto
/** What storage already holds, so loading never triggers a pointless write. */
const known: Record<Auto, string> = { active: 'null', rest: 'null', settings: '' }

async function autosave(name: Auto) {
  const now = auto[name].key()
  const before = known[name]
  if (now === before) return
  known[name] = now
  if (await guard(auto[name].write().then(() => true))) return
  // Keep trying until it is saved, unless a newer change has already gone through.
  if (known[name] !== now) return
  known[name] = before
  window.setTimeout(() => void autosave(name), 2000)
}

async function reload() {
  const { data, local } = await storage.load()
  fill(data)
  state.active = local.active ?? null
  state.rest = local.rest ?? null
  state.lastExportAt = local.lastExportAt ?? null
  for (const name of Object.keys(auto) as Auto[]) known[name] = auto[name].key()
}

export async function init() {
  try {
    await reload()
  } catch (e) {
    console.error(e)
    state.error = e instanceof StorageBusy
      ? 'Chalk is open in another tab on an older version. Close that tab, then open Chalk again.'
      : 'Chalk can’t open its storage. Private browsing blocks it in some browsers, so try a normal window.'
    return
  }
  for (const name of Object.keys(auto) as Auto[]) watch(() => state[name], () => void autosave(name), { deep: true })
  if (channel) channel.onmessage = () => void reload()
  state.ready = true
}

export async function finishActive() {
  if (!state.active) return null
  // Left open for over an hour, it really ended with its last set.
  const end = lastActivity(state.active)
  const done = logged({ ...state.active, finishedAt: Date.now() - end > 3_600_000 ? end : Date.now() })
  const saved = await guard(storage.finishWorkout(done))
  if (!saved) return null
  known.active = known.rest = 'null'
  state.active = null
  state.rest = null
  state.workouts.unshift(saved)
  sort()
  // Ask the browser not to clear our data when space runs low.
  void navigator.storage?.persist?.()
  return saved
}

export function discardActive() {
  const was = state.active
  if (!was) return
  state.active = null
  state.rest = null
  toast('Workout discarded.', 'Undo', () => { state.active = was }, 10_000)
}

export function setUnit(to: Settings['unit']) {
  state.settings.unit = to
  for (const i of state.active?.items ?? [])
    for (const g of i.groups) for (const e of g.entries)
      if (e.doneAt === null && !e.stack) reform(e, toPlain(e, to))
}

export async function backupText(): Promise<string> {
  return JSON.stringify(makeBackup((await storage.load()).data))
}
export async function markExported() {
  state.lastExportAt = Date.now()
  await guard(storage.setLocal('lastExportAt', state.lastExportAt))
}
/** Workouts that would be lost with the phone. */
export const notBackedUp = computed(() => state.workouts.filter((w) => (w.finishedAt ?? 0) > (state.lastExportAt ?? 0)).length)
export async function importData(data: Data, mode: 'merge' | 'replace'): Promise<boolean> {
  if ((await guard(storage.importData(data, mode).then(() => true))) === null) return false
  await reload()
  return true
}

/** When each exercise was last done. */
export const lastDone = computed(() => {
  const out = new Map<string, number>()
  for (const w of state.workouts) for (const i of w.items) if (!out.has(i.exerciseId)) out.set(i.exerciseId, w.startedAt)
  return out
})
/** Exercises whose name, muscle or equipment has every word typed. */
export function searchExercises(text: string): Exercise[] {
  const plain = (s: string) => s.toLowerCase().replace(/-/g, ' ')
  const words = plain(text).split(/\s+/).filter(Boolean)
  return liveExercises.value.filter((e) => {
    const hay = plain(`${e.name} ${e.muscle} ${e.equipment}`)
    return words.every((w) => hay.includes(w))
  })
}

export const nextRoutine = computed(() => nextInRotation(state.routines, state.workouts))
export const today = () => dayKey(Date.now())
