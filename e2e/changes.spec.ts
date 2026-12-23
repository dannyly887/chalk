import { expect, test } from '@playwright/test'
import type { Exercise, Routine, Workout } from '../src/types'
import { activeWorkout, addWorkouts, logSet, pastWorkout, set, start, table } from './helpers'

test('later moves an exercise to the end, and undo puts it back', async ({ page }) => {
  await start(page, 'Push')
  await page.getByRole('button', { name: 'Do this exercise later' }).click()
  await expect(page.getByRole('heading', { name: 'Cable Fly' })).toBeVisible()
  const ends = async () => {
    const items = (await activeWorkout(page))?.items ?? []
    const names = new Map((await table<Exercise>(page, 'exercises')).map((e) => [e.id, e.name]))
    return [names.get(items[0]?.exerciseId), names.get(items.at(-1)?.exerciseId ?? '')]
  }
  await expect.poll(ends).toEqual(['Cable Fly', 'Smith Incline Press'])
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(page.getByRole('heading', { name: 'Smith Incline Press' })).toBeVisible()
  await expect.poll(ends).toEqual(['Smith Incline Press', 'Kneeling Cable Crunch'])
})

test('reordering keeps the logged sets and leaves the routine alone', async ({ page }) => {
  await start(page, 'Push')
  const routine = async () => (await table<Routine>(page, 'routines')).find((r) => r.name === 'Push')?.items.map((i) => i.exerciseId)
  const planned = await routine()
  await logSet(page)
  await page.getByRole('button', { name: /0 of 7/ }).click()
  await page.getByRole('button', { name: 'Reorder' }).click()
  await page.getByRole('button', { name: 'Move Smith Incline Press down' }).click()
  await expect.poll(async () => (await activeWorkout(page))?.items[1].groups[0].entries[0].doneAt).toBeTruthy()
  await page.getByRole('button', { name: 'Done', exact: true }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Close' }).click()
  await expect(page.getByRole('button', { name: 'Log set 2' })).toBeVisible()
  expect(await routine()).toEqual(planned)
})

test('a deleted workout, routine and exercise can each be brought back', async ({ page }) => {
  await page.goto('/')
  await addWorkouts(page, [await pastWorkout(page, 'Push', 'Cable Fly', 3, [[set(50, 8)]])])
  const live = async (name: 'workouts' | 'routines' | 'exercises') =>
    (await table<Workout | Routine | Exercise>(page, name)).filter((r) => !r.deleted).length
  const undoes = async (name: 'workouts' | 'routines' | 'exercises', button: string) => {
    const before = await live(name)
    await page.getByRole('button', { name: button }).click()
    await expect.poll(() => live(name)).toBe(before - 1)
    await page.getByRole('button', { name: 'Undo' }).click()
    await expect.poll(() => live(name)).toBe(before)
  }
  await page.getByRole('link', { name: 'History' }).click()
  await page.getByRole('link', { name: /Push/ }).click()
  await undoes('workouts', 'Delete workout')
  await page.getByRole('link', { name: 'Train' }).click()
  await page.getByRole('link', { name: 'Edit Push' }).click()
  await undoes('routines', 'Delete routine')
  await page.getByRole('link', { name: 'Progress' }).click()
  await page.getByRole('link', { name: /Cable Fly/ }).first().click()
  await undoes('exercises', 'Delete exercise')
})
