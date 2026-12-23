import 'fake-indexeddb/auto'
import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { emptyData, storage, TABLES } from '../src/storage'
import { makeBackup, parseBackup } from '../src/lib/backup'
import { isUuid, namedUuid, uuid } from '../src/lib/ids'
import { starterRoutines } from '../src/lib/seed'
import { defaultSettings, type Routine, type Row } from '../src/types'
import { entry, ex, group, item, workout } from './helpers'

const all = async () => (await storage.load()).data
const routine = (over: Partial<Routine> = {}): Routine => ({ id: uuid(), name: 'R', items: [], position: 0, alternateOf: null, updatedAt: 0, deleted: false, ...over })
const get = async (id: string) => (await all()).routines.find((r) => r.id === id)!

describe('ids', () => {
  it('makes valid UUIDs, random or from a name', () => {
    expect(isUuid(uuid())).toBe(true)
    expect(isUuid(namedUuid('gym:main'))).toBe(true)
    expect(namedUuid('2026-12-01')).toBe(namedUuid('2026-12-01'))
    const days = Array.from({ length: 20000 }, (_, i) => namedUuid(`bodyweight:${i}`))
    expect(new Set(days).size).toBe(days.length)
  })
})

describe('storage', () => {
  it('starts with records that all carry a UUID, a timestamp and a delete flag', async () => {
    const d = await all()
    expect(d.exercises.length).toBeGreaterThan(50)
    for (const t of TABLES) for (const r of d[t] as Row[]) {
      expect(isUuid(r.id), t).toBe(true)
      expect(typeof r.updatedAt, t).toBe('number')
      expect(r.deleted, t).toBe(false)
    }
    const ids = new Set(d.exercises.map((e) => e.id))
    expect(ids.size).toBe(d.exercises.length)
    for (const r of starterRoutines()) for (const i of r.items) expect(ids.has(i.exerciseId)).toBe(true)
  })
  it('stamps every save later than the one before, even if the clock went back', async () => {
    const future = Date.now() + 1e6
    const [saved] = await storage.save('routines', [routine({ updatedAt: future })])
    expect(saved.updatedAt).toBe(future + 1)
    const [now] = await storage.save('routines', [routine()])
    expect(Math.abs(now.updatedAt - Date.now())).toBeLessThan(2000)
  })
  it('marks deleted records and keeps them', async () => {
    const [r] = await storage.save('routines', [routine({ name: 'Gone' })])
    await storage.remove('routines', r.id)
    const after = await get(r.id)
    expect(after).toMatchObject({ name: 'Gone', deleted: true })
    expect(after.updatedAt).toBeGreaterThan(r.updatedAt)
  })
  it('files a workout and clears the active one together', async () => {
    const id = (await all()).exercises[0].id
    const w = workout([item([group([entry(100, 5)])], { exerciseId: id })])
    await storage.setLocal('active', w)
    expect((await storage.load()).local.active?.id).toBe(w.id)
    const saved = await storage.finishWorkout(w)
    const { data, local } = await storage.load()
    expect(local.active).toBeUndefined()
    expect(data.workouts).toEqual([saved])
  })
  it('is the only place that touches IndexedDB', () => {
    const files = readdirSync('src', { recursive: true }).map(String).filter((f) => /\.(ts|vue)$/.test(f))
    const users = files.filter((f) => /from 'idb'|indexedDB\b/.test(readFileSync(`src/${f}`, 'utf8')))
    expect(users.map((f) => f.replaceAll('\\', '/'))).toEqual(['storage/indexeddb.ts'])
    const direct = files.filter((f) => /from '[./]+storage(\/(index|indexeddb))?'/.test(readFileSync(`src/${f}`, 'utf8')))
    expect(direct.filter((f) => !/store\.ts$/.test(f))).toEqual([])
  })
})

describe('backup', () => {
  it('survives a round trip exactly, deleted records included', async () => {
    await storage.save('bodyweights', [{ id: namedUuid('bodyweight:2026-12-01'), day: '2026-12-01', weight: 80.5, unit: 'kg', updatedAt: 5, deleted: false }])
    const meal = { name: 'Eggs', serving: '1 large', grams: 50, kcal: 71.5, protein: 6.3, updatedAt: 5, deleted: false }
    const [f] = await storage.save('foods', [{ ...meal, id: uuid() }])
    await storage.save('diary', [
      { ...meal, id: uuid(), foodId: f.id, day: '2026-12-01', at: 1000, amount: 120, unit: 'g' },
      { ...meal, id: uuid(), name: 'Quick add', serving: '', grams: null, foodId: null, day: '2026-12-01', at: 2000, amount: 1, unit: 'serving' },
    ])
    const before = await all()
    expect(before.routines.some((r) => r.deleted)).toBe(true)
    const file = parseBackup(JSON.stringify(makeBackup(before)))
    await storage.importData(file.data, 'replace')
    expect(await all()).toEqual(before)
  })
  it('replacing marks what the file lacks as deleted and makes the file win', async () => {
    const [a, b] = await storage.save('routines', [routine({ name: 'edited' }), routine({ name: 'extra' })])
    const file = { ...(await all()), routines: [{ ...a, name: 'from file', updatedAt: 1 }] }
    await storage.importData(file, 'replace')
    expect(await get(a.id)).toMatchObject({ name: 'from file', deleted: false })
    expect((await get(a.id)).updatedAt).toBeGreaterThan(a.updatedAt)
    expect((await get(b.id)).deleted).toBe(true)
  })
  it('merging takes new and newer rows, keeps ours otherwise, and leaves settings alone', async () => {
    const [a, b, c] = await storage.save('routines', [routine({ name: 'a' }), routine({ name: 'b' }), routine({ name: 'c' })])
    await storage.remove('routines', c.id)
    const fresh = routine({ name: 'new', updatedAt: 7 })
    await storage.importData({
      ...emptyData(),
      routines: [{ ...a, name: 'old copy', updatedAt: 1 }, { ...b, deleted: true, updatedAt: b.updatedAt + 9 }, c, fresh],
      settings: [{ ...defaultSettings(), unit: 'kg', updatedAt: Date.now() * 2 }],
    }, 'merge')
    expect((await get(a.id)).name).toBe('a')
    expect((await get(b.id)).deleted).toBe(true)
    expect((await get(c.id)).deleted, 'a stale copy must not revive a deleted record').toBe(true)
    expect(await get(fresh.id)).toEqual(fresh)
    expect((await all()).settings[0].unit).toBe('lb')
  })
  it('refuses bad files with a reason', () => {
    const e = ex({ id: uuid() })
    const good = () => JSON.parse(JSON.stringify(makeBackup({
      ...emptyData(), exercises: [e], settings: [defaultSettings()],
      workouts: [workout([item([group([entry(100, 5)])], { exerciseId: e.id })])],
    })))
    expect(() => parseBackup(JSON.stringify(good()))).not.toThrow()
    expect(() => parseBackup('nope')).toThrow('not valid JSON')
    expect(() => parseBackup('null')).toThrow('not a Chalk backup')
    expect(() => parseBackup('{"app":"other"}')).toThrow('not a Chalk backup')
    const GONE = undefined
    const entries = 'workouts.0.items.0.groups.0.entries'
    const cases: [path: string, value: unknown, message: string][] = [
      ['workouts.0.id', 'w1', 'id should be a UUID'],
      ['workouts.0.deleted', GONE, 'deleted should be true or false'],
      [`${entries}.0.weight`, '100', 'weight should be a number'],
      [entries, [], 'left and right'],
      ['exercises', [], 'included in the file'],
      ['exercises.1', e, 'repeated ids'],
      ['routines', GONE, 'routines should be a list'],
      ['settings.0.step', { lb: 0, kg: 1 }, 'more than 0'],
    ]
    expect(() => parseBackup(JSON.stringify({ ...good(), version: 2 }))).toThrow('newer version')
    for (const [path, value, message] of cases) {
      const b = good()
      const keys = path.split('.')
      const last = keys.pop()!
      keys.reduce((o, k) => o[k], b.data)[last] = value
      expect(() => parseBackup(JSON.stringify(b)), message).toThrow(message)
    }
  })
})
