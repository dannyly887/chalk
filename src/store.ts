import { computed, reactive, watch } from 'vue'
import { storage, type Data, type TableName, type Tables } from './storage'
import { defaultSettings, type Exercise, type Gym, type Rest, type Routine, type Settings, type Workout, type BodyWeight } from './types'
import { makeBackup } from './lib/backup'
import { dayKey } from './lib/format'
import { namedUuid } from './lib/ids'
import { convertLoad, loader } from './lib/units'
import { logged, nextInRotation } from './lib/session'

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

/** How weight goes up and down for an exercise at the current gym. */
export const loadsFor = (e: Exercise | undefined, g: Gym | null | undefined = gym.value) =>
  loader(step.value, unit.value, e?.equipment === 'dumbbell' ? g?.dumbbells : null)

export const spec = computed(() => gym.value?.stack ?? null)

let toastId = 0
let toastTimer = 0
export function toast(text: string, action?: string, run?: () => void) {
  window.clearTimeout(toastTimer)
  state.toast = { text, action, run, id: ++toastId }
  toastTimer = window.setTimeout(() => { state.toast = null }, action ? 6000 : 3500)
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
}
function sort() {
  state.routines.sort((a, b) => a.position - b.position)
  state.workouts.sort((a, b) => b.startedAt - a.startedAt)
  state.bodyweights.sort((a, b) => (a.day < b.day ? -1 : 1))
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
  if (await remove(table, row.id)) toast(text, 'Undo', () => void save(table, copy))
}

export function saveBodyWeight(day: string, weight: number) {
  const id = namedUuid(`bodyweight:${day}`)
  const before = state.bodyweights.find((b) => b.id === id)
  return save('bodyweights', { id, day, weight, unit: unit.value, updatedAt: before?.updatedAt ?? 0, deleted: false })
}

function fill(data: Data) {
  const live = <T extends { deleted: boolean }>(rows: T[]) => rows.filter((r) => !r.deleted)
  state.exercises = data.exercises
  state.routines = live(data.routines)
  state.workouts = live(data.workouts)
  state.gyms = live(data.gyms)
  state.bodyweights = live(data.bodyweights)
  state.settings = { ...defaultSettings(), ...data.settings[0] }
  sort()
}

// What storage already holds, so loading never triggers a pointless write.
const known = { active: 'null', rest: 'null', settings: '' }
const settingsKey = () => JSON.stringify({ ...state.settings, updatedAt: 0 })

async function reload() {
  const { data, local } = await storage.load()
  fill(data)
  state.active = local.active ?? null
  state.rest = local.rest ?? null
  state.lastExportAt = local.lastExportAt ?? null
  known.active = JSON.stringify(state.active)
  known.rest = JSON.stringify(state.rest)
  known.settings = settingsKey()
}

export async function init() {
  try {
    await reload()
  } catch (e) {
    console.error(e)
    state.error = 'Chalk can’t open its storage. Private browsing blocks it in some browsers, so try a normal window.'
    return
  }
  // The workout in progress is saved on every change, however small.
  for (const key of ['active', 'rest'] as const)
    watch(() => state[key], (v) => {
      const now = JSON.stringify(v)
      if (now === known[key]) return
      known[key] = now
      void guard(storage.setLocal(key, v as never))
    }, { deep: true })
  watch(() => state.settings, async () => {
    const now = settingsKey()
    if (now === known.settings) return
    known.settings = now
    const saved = await guard(storage.save('settings', [state.settings]))
    if (saved) state.settings.updatedAt = Math.max(state.settings.updatedAt, saved[0].updatedAt)
  }, { deep: true })
  if (channel) channel.onmessage = () => void reload()
  state.ready = true
}

export async function finishActive() {
  if (!state.active) return null
  const done = logged({ ...state.active, finishedAt: Date.now() })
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

export function setUnit(to: Settings['unit']) {
  state.settings.unit = to
  for (const i of state.active?.items ?? [])
    for (const g of i.groups) for (const e of g.entries)
      if (e.doneAt === null && !e.stack) { e.weight = convertLoad(e.weight, e.unit, to); e.unit = to }
}

export async function backupText(): Promise<string> {
  return JSON.stringify(makeBackup((await storage.load()).data))
}
export async function markExported() {
  state.lastExportAt = Date.now()
  await guard(storage.setLocal('lastExportAt', state.lastExportAt))
}
export async function importData(data: Data, mode: 'merge' | 'replace'): Promise<boolean> {
  if ((await guard(storage.importData(data, mode).then(() => true))) === null) return false
  await reload()
  return true
}

export const nextRoutine = computed(() => nextInRotation(state.routines, state.workouts))
export const today = () => dayKey(Date.now())
