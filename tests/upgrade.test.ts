import 'fake-indexeddb/auto'
import { openDB } from 'idb'
import { expect, it } from 'vitest'
import { storage, StorageBusy } from '../src/storage'
import { makeBackup, parseBackup } from '../src/lib/backup'
import { uuid } from '../src/lib/ids'
import { defaultSettings } from '../src/types'
import { entry, ex, group, item, workout } from './helpers'

/** The database as version 1 left it. */
const version1 = () => openDB('chalk', 1, {
  upgrade(db) {
    for (const t of ['exercises', 'routines', 'workouts', 'gyms', 'bodyweights', 'settings']) db.createObjectStore(t, { keyPath: 'id' })
    db.createObjectStore('local')
  },
})

it('adds the food tables to an older database and changes nothing in it', async () => {
  const old = await version1()
  const bench = ex({ id: uuid() })
  const done = workout([item([group([entry(100, 5)])], { exerciseId: bench.id })])
  const settings = { ...defaultSettings(), unit: 'kg' as const, updatedAt: 9 }
  await old.put('exercises', bench)
  await old.put('workouts', done)
  await old.put('settings', settings)
  await old.put('local', done, 'active')

  await expect(storage.load(), 'an older version open elsewhere').rejects.toBeInstanceOf(StorageBusy)
  old.close()

  const { data, local } = await storage.load()
  expect(data).toEqual({ exercises: [bench], routines: [], workouts: [done], gyms: [], bodyweights: [], foods: [], diary: [], settings: [settings] })
  expect(local.active).toEqual(done)
})

it('reads a backup made before food was added', async () => {
  const { data } = await storage.load()
  const old = JSON.parse(JSON.stringify(makeBackup(data)))
  delete old.data.foods
  delete old.data.diary
  expect(parseBackup(JSON.stringify(old)).data).toEqual(data)
})
