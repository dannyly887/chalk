import { expect, test, type Page } from '@playwright/test'
import type { Food, FoodEntry, Settings } from '../src/types'
import { pad, table } from './helpers'

const add = (page: Page) => page.getByRole('button', { name: 'Add food', exact: true }).click()
const diary = async (page: Page) => (await table<FoodEntry>(page, 'diary')).filter((e) => !e.deleted)
const rows = (page: Page) => page.getByRole('main').locator('.rows button')
async function find(page: Page, text: string) {
  await add(page)
  await page.getByRole('searchbox', { name: 'Search foods' }).fill(text)
}
async function quick(page: Page, kcal: string, protein: string) {
  await add(page)
  await page.getByRole('button', { name: 'Quick add', exact: true }).click()
  await pad(page, kcal)
  await page.getByRole('button', { name: 'Next', exact: true }).click()
  await pad(page, protein)
  await page.getByRole('button', { name: 'Log', exact: true }).click()
}
test.beforeEach(({ page }) => page.goto('/#/food'))

test('logs a food by weight, then offers the same amount in one tap', async ({ page }) => {
  await find(page, 'chicken breast, cooked')
  await page.getByRole('button', { name: /^Chicken breast, cooked/ }).click()
  await page.getByRole('button', { name: 'g', exact: true }).click()
  await pad(page, '200')
  await expect(page.getByRole('dialog')).toContainText('330 cal')
  await page.getByRole('button', { name: 'Log', exact: true }).click()
  await expect(rows(page)).toHaveText([/Chicken breast, cooked.*200 g.*330 cal.*62 g protein/])

  await add(page)
  await page.getByRole('button', { name: /^Log Chicken breast, cooked, 200 g/ }).click()
  await expect(rows(page)).toHaveCount(2)
  expect((await diary(page)).map((e) => [e.amount, e.unit])).toEqual([[200, 'g'], [200, 'g']])
  expect(await table<Food>(page, 'foods')).toHaveLength(1)

  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(rows(page)).toHaveCount(1)
  await page.reload()
  await expect(rows(page)).toHaveCount(1)
})

test('quick add, change it, remove it, and put it back', async ({ page }) => {
  await quick(page, '450', '30')
  await expect(rows(page)).toHaveText([/Quick add.*450 cal.*30 g protein/])
  await rows(page).click()
  await pad(page, '500')
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(rows(page)).toHaveText([/500 cal.*30 g protein/])
  await rows(page).click()
  await page.getByRole('button', { name: 'Remove', exact: true }).click()
  await expect(page.getByText('Nothing logged.')).toBeVisible()
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(rows(page)).toHaveText([/500 cal/])
})

test('never logs an empty quick add', async ({ page }) => {
  await add(page)
  await page.getByRole('button', { name: 'Quick add', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Next', exact: true })).toBeDisabled()
  await pad(page, '5')
  await page.getByRole('button', { name: 'Delete a digit' }).click()
  await expect(page.getByRole('button', { name: 'Next', exact: true })).toBeDisabled()
})

test('copies yesterday, and saves foods together as one', async ({ page }) => {
  await page.getByRole('button', { name: 'Previous day' }).click()
  await expect(page.getByRole('heading', { name: 'Yesterday' })).toBeVisible()
  await quick(page, '300', '20')
  await quick(page, '200', '10')
  await expect(rows(page)).toHaveCount(2)
  await page.getByRole('button', { name: 'Next day' }).click()
  await expect(rows(page)).toHaveCount(0)

  await add(page)
  await page.getByRole('button', { name: 'Copy yesterday' }).click()
  await expect(page.getByRole('dialog')).toContainText('500 calories, 30 g protein')
  await page.getByRole('button', { name: 'Log these' }).click()
  await expect(rows(page)).toHaveCount(2)

  await page.getByRole('button', { name: 'Save some as one food' }).click()
  await page.getByLabel('Name').fill('Usual breakfast')
  await expect(page.getByRole('button', { name: 'Save food' })).toBeDisabled()
  for (const b of await page.getByRole('dialog').getByRole('button', { name: /^Quick add/ }).all()) await b.click()
  await page.getByRole('button', { name: 'Save food' }).click()
  await add(page)
  await page.getByRole('button', { name: /^Log Usual breakfast, 1 serving, 500 cal, 30 g protein/ }).click()
  await expect(rows(page)).toHaveCount(3)
})

test('copied foods keep the time they were eaten', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-06-10T19:30:00'))
  await page.goto('/#/food')
  await page.reload()
  await quick(page, '700', '45')
  await page.clock.setFixedTime(new Date('2026-06-11T07:15:00'))
  await page.reload()
  await add(page)
  await page.getByRole('button', { name: 'Copy yesterday' }).click()
  await page.getByRole('button', { name: 'Log these' }).click()
  await expect(rows(page)).toHaveText([/7:30 PM.*700 cal/])
})

test('editing a food corrects the entry it was opened from and leaves other days alone', async ({ page }) => {
  const make = async () => {
    await find(page, 'my shake')
    await page.getByRole('button', { name: 'New food: My shake' }).click()
    await page.getByLabel('One serving is').fill('1 scoop')
    await page.getByLabel('Calories').fill('120')
    await page.getByLabel('Protein, g').fill('24')
    await page.getByRole('button', { name: 'Save food' }).click()
    await page.getByRole('button', { name: 'Log', exact: true }).click()
  }
  await page.getByRole('button', { name: 'Previous day' }).click()
  await make()
  await page.getByRole('button', { name: 'Next day' }).click()
  await add(page)
  await page.getByRole('button', { name: /^Log My shake/ }).click()
  await rows(page).click()
  await page.getByRole('button', { name: 'Edit food' }).click()
  await page.getByLabel('Calories').fill('150')
  await page.getByRole('button', { name: 'Save food' }).click()
  await expect(rows(page)).toHaveText([/150 cal/])
  await page.getByRole('button', { name: 'Previous day' }).click()
  await expect(rows(page)).toHaveText([/120 cal/])
})

test('targets show what is left, then what is over', async ({ page }) => {
  await page.getByRole('button', { name: 'Change daily targets' }).click()
  await page.getByRole('textbox', { name: /Protein target/ }).fill('150')
  await page.getByRole('textbox', { name: 'Calorie target' }).fill('2000')
  await page.getByRole('button', { name: 'Save targets' }).click()
  await quick(page, '600', '40')
  const main = page.getByRole('main')
  await expect(main).toContainText('110 g protein left')
  await expect(main).toContainText('1,400 calories left')
  await quick(page, '1500', '20')
  await expect(main).toContainText('100 calories over')
  await expect.poll(async () => (await table<Settings>(page, 'settings'))[0]).toMatchObject({ kcalTarget: 2000, proteinTarget: 150 })
})

test('progress shows the average of the days before today', async ({ page }) => {
  await quick(page, '900', '90')
  await page.getByRole('button', { name: 'Previous day' }).click()
  await quick(page, '2100', '140')
  await page.getByRole('link', { name: 'Progress' }).click()
  await expect(page.getByRole('main')).toContainText('from 1 day with food logged')
  await expect(page.getByRole('link', { name: /^Calories/ })).toContainText('2,100')
})
