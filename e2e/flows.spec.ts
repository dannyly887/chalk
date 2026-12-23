import { expect, test } from '@playwright/test'
import type { Routine, Workout } from '../src/types'
import { activeWorkout, addWorkouts, cell, loggedSets, logSet, open, pastWorkout, set, start, table } from './helpers'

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
  await open(page, /Dumbbell Lateral Raise/)
  await expect(page.getByRole('main')).toContainText('5 days ago')
  await expect(page.getByRole('main')).toContainText('17.5 × 7')
  await expect(cell(page, 'weight')).toHaveText('20')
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
  const row = await cell(page, 'reps', 'Set 2').boundingBox()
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
  await open(page, /Smith Incline Press/)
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

test('each set says what to go for, and one tap sets it', async ({ page }) => {
  await page.goto('/')
  await addWorkouts(page, [
    await pastWorkout(page, 'Push', 'Smith Incline Press', 5, [[set(100, 8)], [set(100, 7)]]),
    await pastWorkout(page, 'Push', 'Dumbbell Lateral Raise', 5, [[set(20, 8)], [set(20, 8)]]),
  ])
  await start(page, 'Push')
  await expect(page.getByRole('main')).toContainText('You got 8 at 100 last time. Get 8 again.')
  await logSet(page, 'Log set 1')
  await expect(page.getByRole('main')).toContainText('You got 7 at 100 last time.')
  await page.getByRole('button', { name: 'Go for 8' }).click()
  await expect(cell(page, 'reps', 'Set 2')).toHaveText('8')

  await open(page, /Dumbbell Lateral Raise/)
  await page.getByRole('button', { name: 'Go up to 22.5 × 6' }).click()
  for (const s of ['Set 1', 'Set 2']) {
    await expect(cell(page, 'weight', s)).toHaveText('22.5')
    await expect(cell(page, 'reps', s)).toHaveText('6')
  }
})

test('warm-ups are worked out from the working weight', async ({ page }) => {
  await page.goto('/')
  await addWorkouts(page, [await pastWorkout(page, 'Push', 'Dumbbell Lateral Raise', 5, [[set(40, 8)], [set(40, 7)]])])
  await start(page, 'Push')
  await open(page, /Dumbbell Lateral Raise/)
  await page.getByRole('button', { name: 'Warm-up' }).click()
  await expect.poll(async () => (await activeWorkout(page))?.items[3].groups.map((g) => [g.kind, g.entries[0].weight, g.entries[0].reps]))
    .toEqual([['warmup', 20, 8], ['warmup', 30, 4], ['work', 40, 8], ['work', 40, 7]])
  await expect(page.getByRole('button', { name: 'Log warm-up' })).toBeVisible()
})

test('the numbered strip jumps to any exercise and shows what is done', async ({ page }) => {
  await start(page, 'Push')
  const strip = page.getByRole('navigation', { name: 'Exercises' })
  await logSet(page)
  await strip.getByRole('button', { name: /^4\. / }).click()
  await expect(page.getByRole('heading', { name: 'Dumbbell Lateral Raise' })).toBeVisible()
  await strip.getByRole('button', { name: '1. Smith Incline Press, 1 of 2 sets' }).click()
  await expect(page.getByRole('button', { name: 'Log set 2' })).toBeVisible()
})

test('keeps today’s extra set in the routine only when asked, and can undo it', async ({ page }) => {
  await page.goto('/')
  const sets = async () => (await table<Routine>(page, 'routines')).find((r) => r.name === 'Push')?.items[0].sets
  const run = async (keep: boolean) => {
    await start(page, 'Push')
    await page.getByRole('button', { name: 'Set', exact: true }).click()
    for (const n of [1, 2, 3]) await logSet(page, `Log set ${n}`)
    await page.getByRole('button', { name: 'Finish' }).first().click()
    await expect(page.getByRole('dialog')).toContainText('1 extra set, saved to Push')
    await expect(page.getByRole('dialog')).toContainText('Chest3 sets')
    if (keep) await page.getByRole('checkbox', { name: /Keep today/ }).check()
    await page.getByRole('button', { name: 'Save workout' }).click()
    await expect(page.getByText('Workout saved.')).toBeVisible()
  }
  await run(false)
  expect(await sets()).toBe(2)
  await run(true)
  await expect.poll(sets).toBe(3)
  await page.getByRole('button', { name: 'Undo update' }).click()
  await expect.poll(sets).toBe(2)
})
