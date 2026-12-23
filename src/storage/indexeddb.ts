import { openDB, type IDBPDatabase } from 'idb'
import { seedExercises, seedGyms, starterRoutines } from '../lib/seed'
import { defaultSettings, type Row } from '../types'
import { emptyData, FOOD_TABLES, StorageBusy, TABLES, type Local, type Storage } from './types'

// This is the only file that knows about IndexedDB.
const LOCAL = 'local'

let opening: Promise<IDBPDatabase> | null = null
function open() {
  opening ??= new Promise<IDBPDatabase>((ok, no) => {
    openDB('chalk', 2, {
      // Each version adds its own step. Creating a table twice would fail.
      upgrade(db, from, _to, tx) {
        if (from < 1) {
          for (const t of TABLES.filter((x) => !FOOD_TABLES.includes(x))) db.createObjectStore(t, { keyPath: 'id' })
          db.createObjectStore(LOCAL)
          for (const e of seedExercises()) void tx.objectStore('exercises').put(e)
          for (const g of seedGyms()) void tx.objectStore('gyms').put(g)
          for (const r of starterRoutines()) void tx.objectStore('routines').put(r)
          void tx.objectStore('settings').put(defaultSettings())
        }
        if (from < 2) for (const t of FOOD_TABLES) db.createObjectStore(t, { keyPath: 'id' })
      },
      // Another tab still runs an older version, and the upgrade can't start until it closes.
      blocked() { no(new StorageBusy()) },
      terminated() { opening = null },
    }).then(ok, no)
  }).catch((e) => { opening = null; throw e })
  return opening
}

/** Vue proxies can't be stored, so everything is written as plain data. */
const plain = <T>(v: T): T => JSON.parse(JSON.stringify(v))
/** Always later than the version it replaces, even if the phone's clock was set back. */
const stamp = (before = 0) => Math.max(Date.now(), before + 1)
const same = (a: Row, b: Row) => {
  const bare = (r: Row) => JSON.stringify(Object.entries({ ...r, updatedAt: 0 }).sort(([x], [y]) => (x < y ? -1 : 1)))
  return bare(a) === bare(b)
}

export const indexedDbStorage: Storage = {
  async load() {
    const db = await open()
    const tx = db.transaction([...TABLES, LOCAL])
    const data = emptyData()
    const read = (key: keyof Local) => tx.objectStore(LOCAL).get(key)
    const [active, rest, lastExportAt] = await Promise.all([
      read('active'), read('rest'), read('lastExportAt'),
      ...TABLES.map(async (t) => { data[t] = await tx.objectStore(t).getAll() }),
    ])
    await tx.done
    return { data, local: { active, rest, lastExportAt } as Partial<Local> }
  },

  async save(table, rows) {
    const copies = plain(rows).map((r) => ({ ...r, updatedAt: stamp(r.updatedAt) }))
    const tx = (await open()).transaction(table, 'readwrite')
    for (const r of copies) void tx.store.put(r)
    await tx.done
    return copies
  },

  async remove(table, id) {
    const tx = (await open()).transaction(table, 'readwrite')
    const row = (await tx.store.get(id)) as Row | undefined
    if (row) void tx.store.put({ ...row, deleted: true, updatedAt: stamp(row.updatedAt) })
    await tx.done
  },

  async setLocal(key, value) {
    const copy = plain(value)
    const db = await open()
    if (copy === null) await db.delete(LOCAL, key)
    else await db.put(LOCAL, copy, key)
  },

  async finishWorkout(workout) {
    const copy = { ...plain(workout), updatedAt: stamp(workout.updatedAt) }
    const tx = (await open()).transaction(['workouts', LOCAL], 'readwrite')
    void tx.objectStore('workouts').put(copy)
    void tx.objectStore(LOCAL).delete('active')
    void tx.objectStore(LOCAL).delete('rest')
    await tx.done
    return copy
  },

  async importData(incoming, mode) {
    const copy = plain(incoming)
    const tx = (await open()).transaction(TABLES, 'readwrite')
    for (const t of TABLES) {
      if (mode === 'merge' && t === 'settings') continue
      const store = tx.objectStore(t)
      const mine = new Map(((await store.getAll()) as Row[]).map((r) => [r.id, r]))
      for (const row of copy[t] as Row[]) {
        const have = mine.get(row.id)
        mine.delete(row.id)
        if (!have) void store.put(row)
        else if (mode === 'merge') { if (row.updatedAt > have.updatedAt) void store.put(row) }
        // Replacing is a new edit, so it has to be newer than what it replaces.
        else if (!same(row, have)) void store.put({ ...row, updatedAt: stamp(Math.max(have.updatedAt, row.updatedAt)) })
      }
      if (mode === 'replace')
        for (const r of mine.values()) if (!r.deleted) void store.put({ ...r, deleted: true, updatedAt: stamp(r.updatedAt) })
    }
    await tx.done
  },
}
