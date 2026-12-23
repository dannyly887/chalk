import { expect, test } from '@playwright/test'
import type { Exercise, Workout } from '../src/types'
import { activeWorkout, addWorkouts, cell, loggedSets, logSet, open, pad, pastWorkout, set, start, table } from './helpers'

test('a double tap on Log saves one set', async ({ page }) => {
  await start(page, 'Push')
  const log = page.getByRole('button', { name: 'Log set 1' })
  const box = (await log.boundingBox())!
  await page.mouse.dblclick(box.x + box.width / 2, box.y + box.height / 2, { delay: 20 })
  await page.waitForTimeout(300)
  expect(loggedSets(await activeWorkout(page))).toHaveLength(1)
})

test('asks for a weight before logging 0 lb, and never logs 0 reps', async ({ page }) => {
  await start(page, 'Push')
  await open(page, /Dumbbell Lateral Raise/)
  await page.getByRole('button', { name: 'Log set 1' }).click()
  await expect(page.getByText('Enter a weight first.')).toBeVisible()
  await expect(cell(page, 'weight')).toHaveAttribute('aria-pressed', 'true')
  expect(loggedSets(await activeWorkout(page))).toHaveLength(0)

  await cell(page, 'reps').click()
  await pad(page, '0')
  await expect(cell(page, 'reps')).toHaveText('6')
})

test('a tick logs its set, and a second tick takes it back', async ({ page }) => {
  await page.goto('/')
  await addWorkouts(page, [await pastWorkout(page, 'Push', 'Smith Incline Press', 5, [[set(100, 7)], [set(100, 6)]])])
  await start(page, 'Push')
  const tick = page.getByRole('button', { name: 'Set 2 done' })
  await tick.click()
  await expect(tick).toHaveAttribute('aria-pressed', 'true')
  await expect.poll(async () => loggedSets(await activeWorkout(page)).map((e) => e.reps)).toEqual([6])
  await expect(page.getByRole('button', { name: 'Log set 1' })).toBeVisible()
  await tick.click()
  await expect.poll(async () => loggedSets(await activeWorkout(page))).toHaveLength(0)
  await expect(page.getByRole('timer')).toBeHidden()
})

test('removing sets from a past workout can be undone, down to the last one', async ({ page }) => {
  await page.goto('/')
  await addWorkouts(page, [await pastWorkout(page, 'Push', 'Dumbbell Lateral Raise', 5, [[set(20, 8)], [set(17.5, 7)]])])
  const live = async () => (await table<Workout>(page, 'workouts')).filter((w) => !w.deleted)
  await page.getByRole('link', { name: 'History' }).click()
  await page.getByRole('link', { name: /Push/ }).click()
  await page.getByRole('button', { name: 'Edit 20 times 8' }).click()
  await page.getByRole('button', { name: 'Remove set' }).click()
  await expect.poll(async () => loggedSets((await live())[0])).toHaveLength(1)
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect.poll(async () => loggedSets((await live())[0])).toHaveLength(2)

  for (const name of ['Edit 20 times 8', 'Edit 17.5 times 7']) {
    await page.getByRole('button', { name }).click()
    await page.getByRole('button', { name: 'Remove set' }).click()
  }
  await expect.poll(live).toHaveLength(0)
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect.poll(live).toHaveLength(1)
  expect(loggedSets((await live())[0])).toHaveLength(1)
})

test('a set that could not be saved is saved again by itself', async ({ page }) => {
  await start(page, 'Push')
  await expect.poll(() => activeWorkout(page)).toBeTruthy()
  await page.evaluate(() => {
    const real = IDBObjectStore.prototype.put
    IDBObjectStore.prototype.put = () => { throw new DOMException('full', 'QuotaExceededError') }
    setTimeout(() => { IDBObjectStore.prototype.put = real }, 800)
  })
  await page.getByRole('button', { name: 'Log set 1' }).click()
  await expect(page.getByText(/could not be saved/)).toBeVisible()
  await expect.poll(async () => loggedSets(await activeWorkout(page)).length, { timeout: 8000 }).toBe(1)
})

test('a failed Save workout says so in the sheet and loses nothing', async ({ page }) => {
  await start(page, 'Push')
  await logSet(page)
  await page.getByRole('button', { name: 'Finish' }).first().click()
  await page.evaluate(() => { IDBDatabase.prototype.transaction = () => { throw new DOMException('full', 'QuotaExceededError') } })
  await page.getByRole('button', { name: 'Save workout' }).click()
  await expect(page.getByRole('dialog').getByRole('alert')).toBeVisible()
  await page.reload()
  expect(loggedSets(await activeWorkout(page))).toHaveLength(1)
})

test('an exercise note is kept when the sheet is closed', async ({ page }) => {
  await start(page, 'Push')
  await page.getByRole('button', { name: 'More', exact: true }).click()
  await page.getByRole('button', { name: /exercise note/ }).click()
  await page.getByRole('dialog').getByRole('textbox').fill('Seat 4')
  await page.getByRole('dialog').getByRole('button', { name: 'Close' }).click()
  await expect.poll(async () => (await table<Exercise>(page, 'exercises')).find((e) => e.name === 'Smith Incline Press')?.note).toBe('Seat 4')
})

test('reminds you to back up after five workouts, until you do', async ({ page }) => {
  await page.goto('/')
  const reminder = page.getByText(/5 workouts not backed up yet/)
  await addWorkouts(page, await Promise.all([1, 2, 3, 4].map((d) => pastWorkout(page, 'Push', 'Cable Fly', d, [[set(50, 8)]]))))
  await expect(page.getByRole('button', { name: 'Start Pull' })).toBeVisible()
  await expect(page.getByText(/not backed up yet/)).toBeHidden()
  await addWorkouts(page, [await pastWorkout(page, 'Push', 'Cable Fly', 5, [[set(50, 8)]])])
  await expect(reminder).toBeVisible()
  const file = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Back up' }).click()
  expect((await file).suggestedFilename()).toMatch(/^chalk-backup-.*\.json$/)
  await expect(reminder).toBeHidden()
})
