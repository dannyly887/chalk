import { expect, test, type Page } from '@playwright/test'
import type { Workout } from '../src/types'
import { activeWorkout, addWorkouts, loggedSets, logSet, pastWorkout, set, start, table } from './helpers'

/** Records when each beep is due, in seconds from now, and whether it was cancelled. */
const watchBeeps = (page: Page) => page.addInitScript(() => {
  const beeps: { due: number; cancelled: boolean }[] = []
  Object.assign(window, { beeps })
  const mine = new WeakMap<object, (typeof beeps)[number]>()
  const { start, stop } = OscillatorNode.prototype
  OscillatorNode.prototype.start = function (at = 0) {
    const b = { due: at - this.context.currentTime, cancelled: false }
    beeps.push(b)
    mine.set(this, b)
    start.call(this, at)
  }
  OscillatorNode.prototype.stop = function (at) {
    if (at === undefined) mine.get(this)!.cancelled = true
    stop.call(this, at)
  }
})
const pending = (page: Page) =>
  page.evaluate(() => (window as unknown as { beeps: { due: number; cancelled: boolean }[] }).beeps.filter((b) => !b.cancelled).map((b) => Math.round(b.due)))

/** Changes the workout in progress on disk, then reloads. */
async function editActive(page: Page, key: string, change: (v: never) => void) {
  await page.evaluate(async ([k, fn]) => {
    const db = await new Promise<IDBDatabase>((ok) => { const q = indexedDB.open('chalk'); q.onsuccess = () => ok(q.result) })
    const store = db.transaction('local', 'readwrite').objectStore('local')
    const v = await new Promise<object>((ok) => { const q = store.get(k); q.onsuccess = () => ok(q.result) })
    new Function('v', `(${fn})(v)`)(v)
    await new Promise((ok) => { store.put(v, k).onsuccess = ok })
    db.close()
  }, [key, change.toString()])
  await page.reload()
}

test('the rest sound is set again after a reload', async ({ page }) => {
  await watchBeeps(page)
  await start(page, 'Push')
  await logSet(page)
  expect(await pending(page)).toHaveLength(3)
  await page.reload()
  await expect(page.getByText(/^Rest \d/).or(page.getByRole('timer')).first()).toBeVisible()
  await page.mouse.click(180, 20)
  await expect.poll(() => pending(page)).toHaveLength(3)
  expect((await pending(page))[0]).toBeGreaterThan(60)
})

test('coming back to the app corrects the sound, and drops it once rest is over', async ({ page }) => {
  await watchBeeps(page)
  await start(page, 'Push')
  await logSet(page)
  const back = () => page.evaluate(() => { document.dispatchEvent(new Event('visibilitychange')) })
  await back()
  expect(await pending(page)).toHaveLength(3)
  await page.evaluate(() => { const real = Date.now; Date.now = () => real() + 200_000 })
  await back()
  expect(await pending(page)).toHaveLength(0)
})

test('a message never covers the Start button', async ({ page }) => {
  await start(page, 'Push')
  await logSet(page)
  await page.getByRole('button', { name: 'Finish' }).first().click()
  await page.getByRole('button', { name: 'Save workout' }).click()
  await page.getByRole('link', { name: 'Train' }).click()
  const toast = (await page.getByText('Workout saved.').boundingBox())!
  const button = (await page.getByRole('button', { name: 'Start Pull' }).boundingBox())!
  expect(toast.y + toast.height).toBeLessThanOrEqual(button.y)
})

test('a workout left open overnight can be finished from Train and ends at its last set', async ({ page }) => {
  await start(page, 'Push')
  await logSet(page)
  await editActive(page, 'active', (w: Workout) => {
    const ago = 14 * 3_600_000
    w.startedAt -= ago + 600_000
    for (const e of w.items.flatMap((i) => i.groups.flatMap((g) => g.entries))) if (e.doneAt) e.doneAt -= ago
  })
  await page.goto('/')
  await expect(page.getByText(/Push is still open/)).toBeVisible()
  await page.getByRole('button', { name: 'Finish it' }).click()
  await expect(page.getByRole('main')).toContainText('10 min')
  const [saved] = await table<Workout>(page, 'workouts')
  expect(Math.round((saved.finishedAt! - saved.startedAt) / 60_000)).toBe(10)
})

test('a discarded workout can be brought back', async ({ page }) => {
  await start(page, 'Push')
  await logSet(page)
  await page.getByRole('button', { name: 'Finish' }).first().click()
  await page.getByRole('button', { name: 'Discard workout' }).click()
  await expect(page.getByText(/^Logged/)).toBeHidden()
  await expect.poll(() => activeWorkout(page)).toBeUndefined()
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect.poll(async () => loggedSets(await activeWorkout(page)).length).toBe(1)
})

test('a backup that cannot be made says so', async ({ page }) => {
  await page.goto('/')
  await addWorkouts(page, [await pastWorkout(page, 'Push', 'Cable Fly', 1, [[set(50, 8)]])])
  await page.getByRole('link', { name: 'Settings' }).click()
  await page.evaluate(() => { IDBDatabase.prototype.transaction = () => { throw new Error('closed') } })
  await page.getByRole('button', { name: 'Export JSON' }).click()
  await expect(page.getByText(/backup could not be made/)).toBeVisible()
})
