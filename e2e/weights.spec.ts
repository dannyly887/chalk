import { expect, test, type Page } from '@playwright/test'
import { activeWorkout, cell, loggedSets, logSet, open, pad, start } from './helpers'

async function openExercise(page: Page, name: RegExp) {
  await start(page, 'Push')
  await open(page, name)
}

test('switching to kg and back leaves a planned weight as it was', async ({ page }) => {
  await openExercise(page, /Dumbbell Lateral Raise/)
  await cell(page, 'weight').click()
  await pad(page, '52.5')
  for (const u of ['kg', 'lb']) {
    await page.getByRole('button', { name: 'More', exact: true }).click()
    await page.getByRole('button', { name: `Show weights in ${u}` }).click()
  }
  await expect(cell(page, 'weight')).toHaveText('52.5')
})

test('a dumbbell weight says it is for each hand', async ({ page }) => {
  await openExercise(page, /Dumbbell Lateral Raise/)
  await expect(page.getByRole('main')).toContainText('lb each')
})

test('switching to plate numbers and back leaves a typed weight as it was', async ({ page }) => {
  await openExercise(page, /Rope Pushdown/)
  await page.getByRole('button', { name: 'lb', exact: true }).click()
  await cell(page, 'weight').click()
  await pad(page, '41')
  await page.getByRole('button', { name: 'Plate #' }).click()
  await page.getByRole('button', { name: 'lb', exact: true }).click()
  await expect(cell(page, 'weight')).toHaveText('41')
})

test('from lb, one tap on a pulley, handle or add-on goes to plates set up that way', async ({ page }) => {
  await openExercise(page, /Rope Pushdown/)
  const rig = page.getByRole('group', { name: 'How the weight is set' })
  const lb = rig.getByRole('button', { name: 'lb', exact: true })
  await lb.click()
  await cell(page, 'weight').click()
  await pad(page, '40')
  await rig.getByRole('button', { name: '1:1' }).click()
  await expect(cell(page, 'weight')).toHaveText(/#4\s*40 lb/)
  await expect(rig.getByRole('button', { name: '1:1' })).toHaveAttribute('aria-pressed', 'true')
  await lb.click()
  await expect(cell(page, 'weight')).toHaveText('40')
  await expect(rig.getByRole('button', { name: '1:1' })).toHaveAttribute('aria-pressed', 'false')
  await rig.getByRole('button', { name: '2:1' }).click()
  await expect(cell(page, 'weight')).toHaveText(/#8\s*40 lb/)
  await lb.click()
  await rig.getByRole('checkbox', { name: 'Add-on weight' }).click()
  await expect(cell(page, 'weight')).toHaveText(/#8\+\s*42.5 lb/)
})

test('the pad replaces a number, corrects it, and refuses plates the stack does not have', async ({ page }) => {
  await openExercise(page, /Rope Pushdown/)
  await cell(page, 'weight').click()
  await pad(page, '17')
  await expect(cell(page, 'weight')).toHaveText(/#1\s*5 lb/)
  await pad(page, '6')
  await expect(cell(page, 'weight')).toHaveText(/#16\s*80 lb/)
  await page.getByRole('button', { name: 'Delete a digit' }).click()
  await expect(cell(page, 'weight')).toHaveText(/#1\s*5 lb/)
  await cell(page, 'reps').click()
  await page.keyboard.type('012')
  await expect(cell(page, 'reps')).toHaveText('12')
  // The second set had the same weight, so it follows. Its reps are its own.
  await expect(cell(page, 'weight', 'Set 2')).toHaveText(/#1\s*5 lb/)
  await expect(cell(page, 'reps', 'Set 2')).toHaveText('6')
  await logSet(page, 'Log set 1')
  expect(loggedSets(await activeWorkout(page))[0]).toMatchObject({ weight: 5, reps: 12, stack: { plates: 1 } })
})
