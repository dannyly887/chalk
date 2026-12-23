import { expect, test, type Page } from '@playwright/test'
import { start } from './helpers'

const box = (page: Page) => page.getByLabel('Weight', { exact: true }).getByRole('textbox')
async function openExercise(page: Page, name: RegExp) {
  await start(page, 'Push')
  await page.getByRole('button', { name: /0 of 7/ }).click()
  await page.getByRole('dialog').getByRole('button', { name }).click()
}

test('switching to kg and back leaves a planned weight as it was', async ({ page }) => {
  await openExercise(page, /Dumbbell Lateral Raise/)
  await box(page).fill('52.5')
  await page.keyboard.press('Enter')
  for (const u of ['kg', 'lb']) {
    await page.getByRole('button', { name: 'More', exact: true }).click()
    await page.getByRole('button', { name: `Show weights in ${u}` }).click()
  }
  await expect(box(page)).toHaveValue('52.5')
})

test('a dumbbell weight says it is for each hand', async ({ page }) => {
  await openExercise(page, /Dumbbell Lateral Raise/)
  await expect(page.getByRole('group', { name: 'Weight', exact: true })).toContainText('lb each')
})

test('switching to plate numbers and back leaves a typed weight as it was', async ({ page }) => {
  await openExercise(page, /Rope Pushdown/)
  // Folded away until tapped, because it rarely changes.
  await expect(page.getByRole('button', { name: 'Plate #' })).toBeHidden()
  await page.getByRole('button', { name: /Setup: 2:1/ }).click()
  await page.getByRole('button', { name: 'lb', exact: true }).click()
  await box(page).fill('41')
  await page.keyboard.press('Enter')
  await page.getByRole('button', { name: 'Plate #' }).click()
  await page.getByRole('button', { name: 'lb', exact: true }).click()
  await expect(box(page)).toHaveValue('41')
})
