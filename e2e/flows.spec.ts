import { expect, test } from '@playwright/test'
import type { Workout } from '../src/types'
import { activeWorkout, addWorkouts, loggedSets, logSet, pastWorkout, set, start, table } from './helpers'

test('start a workout, log sets, reload midway, finish', async ({ page }) => {
  await start(page, 'Push')
  await expect(page.getByRole('heading', { name: 'Smith Incline Press' })).toBeVisible()
  await page.getByRole('button', { name: 'More Plate number' }).click()
  await logSet(page)
  await expect(page.getByRole('timer')).toBeVisible()

  await page.reload()
  await expect(page.getByRole('heading', { name: 'Smith Incline Press' })).toBeVisible()
  await logSet(page, 'Log set 2')
  await expect(page.getByRole('heading', { name: 'Cable Fly' })).toBeVisible()
  expect(loggedSets(await activeWorkout(page)).map((e) => [e.weight, e.reps])).toEqual([[20, 6], [20, 6]])

  await page.getByRole('button', { name: 'Finish' }).first().click()
  await page.getByRole('button', { name: 'Save workout' }).click()
  await expect(page.getByRole('heading', { name: 'Push' })).toBeVisible()
  const saved = await table<Workout>(page, 'workouts')
  expect(saved).toHaveLength(1)
  expect(loggedSets(saved[0])).toHaveLength(2)
  expect(await activeWorkout(page)).toBeUndefined()
})

test('shows what you did last time and fills it in, so one tap repeats it', async ({ page }) => {
  await page.goto('/')
  await addWorkouts(page, [await pastWorkout(page, 'Push', 'Dumbbell Lateral Raise', 5, [[set(20, 8)], [set(17.5, 7)]])])
  await start(page, 'Push')
  await page.getByRole('button', { name: /0 of 7/ }).click()
  await page.getByRole('dialog').getByRole('button', { name: /Dumbbell Lateral Raise/ }).click()
  await expect(page.getByRole('main')).toContainText('5 days ago')
  await expect(page.getByRole('main')).toContainText('17.5 × 7')
  await expect(page.getByLabel('Weight', { exact: true }).getByRole('textbox')).toHaveValue('20')
  await logSet(page, 'Log set 1')
  expect(loggedSets(await activeWorkout(page))[0]).toMatchObject({ weight: 20, reps: 8 })
})

test('shows records and progress for an exercise', async ({ page }) => {
  await page.goto('/')
  await addWorkouts(page, [
    await pastWorkout(page, 'Push', 'Dumbbell Lateral Raise', 14, [[set(15, 8)], [set(15, 8)]]),
    await pastWorkout(page, 'Push', 'Dumbbell Lateral Raise', 7, [[set(20, 6)], [set(20, 6)]]),
  ])
  await page.getByRole('link', { name: 'Progress' }).click()
  await page.getByRole('link', { name: /Dumbbell Lateral Raise/ }).first().click()
  await expect(page.getByRole('heading', { name: 'Records' })).toBeVisible()
  await expect(page.getByRole('main')).toContainText('Heaviest')
  // 20 x (1 + 6/30)
  await expect(page.getByRole('main')).toContainText('24 lb')
  await page.getByRole('link', { name: /20 × 6/ }).first().click()
  await expect(page.getByRole('heading', { name: 'Push' })).toBeVisible()
})

test('opens history and records from the workout without losing the place', async ({ page }) => {
  await page.goto('/')
  await addWorkouts(page, [await pastWorkout(page, 'Push', 'Smith Incline Press', 5, [[set(100, 8)]])])
  await start(page, 'Push')
  await page.getByRole('heading', { name: 'Smith Incline Press' }).getByRole('button').click()
  const sheet = page.getByRole('dialog')
  await expect(sheet).toContainText('100 × 8')
  await expect(sheet).toContainText('Est. 1-rep max')
  await sheet.getByRole('button', { name: 'Close' }).click()
  await expect(page.getByRole('button', { name: 'Log set 1' })).toBeVisible()
})

test('after a set, Undo is offered and the next set stays in view', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 })
  await page.goto('/')
  await addWorkouts(page, [await pastWorkout(page, 'Push', 'Smith Incline Press', 5, [[set(100, 7)], [set(100, 7)]])])
  await start(page, 'Push')
  await logSet(page, 'Log set 1')
  const row = await page.getByRole('list', { name: 'Sets' }).getByRole('button', { pressed: true }).boundingBox()
  const dock = await page.getByRole('region', { name: 'Log a set' }).boundingBox()
  expect(row!.y + row!.height).toBeLessThanOrEqual(dock!.y + 1)
  await expect(page.locator('.toast')).toHaveCount(0)
  await page.getByRole('button', { name: 'Undo the last set' }).click()
  await expect(page.getByRole('button', { name: 'Log set 1' })).toBeVisible()
  await expect.poll(async () => loggedSets(await activeWorkout(page)).length).toBe(0)
  await expect(page.getByRole('timer')).toBeHidden()
})

test('a record is marked on the set, during the workout and afterwards', async ({ page }) => {
  await page.goto('/')
  await addWorkouts(page, [await pastWorkout(page, 'Push', 'Smith Incline Press', 5, [[set(100, 7)], [set(100, 7)]])])
  await start(page, 'Push')
  await page.getByRole('button', { name: 'More Reps' }).click()
  await logSet(page, 'Log set 1')
  await logSet(page, 'Log set 2')
  await page.getByRole('button', { name: /0 of 7|1 of 7/ }).click()
  await page.getByRole('dialog').getByRole('button', { name: /Smith Incline Press/ }).click()
  await expect(page.getByRole('list', { name: 'Sets' }).getByText('PR')).toHaveCount(1)
  await page.getByRole('button', { name: 'Finish' }).first().click()
  await page.getByRole('button', { name: 'Save workout' }).click()
  await expect(page.getByRole('button', { name: /PR: Best est. 1-rep max/ })).toHaveCount(1)
})

test('a finished workout says how it went against last time', async ({ page }) => {
  await page.goto('/')
  await addWorkouts(page, [await pastWorkout(page, 'Push', 'Smith Incline Press', 5, [[set(100, 7)], [set(100, 7)]])])
  await start(page, 'Push')
  await page.getByRole('button', { name: 'More Reps' }).click()
  await logSet(page, 'Log set 1')
  await logSet(page, 'Log set 2')
  await page.getByRole('button', { name: 'Finish' }).first().click()
  await page.getByRole('button', { name: 'Save workout' }).click()
  await expect(page.getByRole('main')).toContainText('Since last time: 1 up')
  await expect(page.getByRole('main')).toContainText('1 more rep than')
})
