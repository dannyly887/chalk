import { describe, expect, it } from 'vitest'
import { COMMON_FOODS } from '../src/lib/commonFoods'
import { amountText, eaten, inUnit, lastAmount, proteinFor, searchFoods, total, usualFoods, weekAverage } from '../src/lib/food'
import { dayKey } from '../src/lib/format'
import { uuid } from '../src/lib/ids'
import type { Food, FoodEntry } from '../src/types'

const food = (over: Partial<Food> = {}): Food => ({
  id: uuid(), name: 'Chicken breast', serving: '1 breast', grams: 172, kcal: 283.8, protein: 53.3, updatedAt: 1, deleted: false, ...over,
})
const at = (daysAgo: number, hour = 12) => { const d = new Date(2026, 11, 23, hour); d.setDate(d.getDate() - daysAgo); return d.getTime() }
const ate = (f: Food, when: number, over: Partial<FoodEntry> = {}): FoodEntry => ({
  ...f, id: uuid(), foodId: f.id, day: dayKey(when), at: when, amount: 1, unit: 'serving', ...over,
})

describe('amounts', () => {
  const f = food()
  it('works out grams, ounces and servings', () => {
    expect(eaten({ ...f, amount: 2, unit: 'serving' })).toEqual({ kcal: 567.6, protein: 106.6 })
    expect(eaten({ ...f, amount: 200, unit: 'g' }).kcal).toBeCloseTo(330)
    expect(eaten({ ...f, amount: 6, unit: 'oz' }).protein).toBeCloseTo(52.7, 1)
  })
  it('keeps the same food when the unit changes', () => {
    expect(inUnit({ amount: 1, unit: 'serving', grams: 172 }, 'g')).toEqual({ amount: 172, unit: 'g' })
    expect(inUnit({ amount: 172, unit: 'g', grams: 172 }, 'oz')).toEqual({ amount: 6.1, unit: 'oz' })
    expect(inUnit({ amount: 86, unit: 'g', grams: 172 }, 'serving')).toEqual({ amount: 0.5, unit: 'serving' })
    expect(inUnit({ amount: 2, unit: 'serving', grams: null }, 'g')).toEqual({ amount: 2, unit: 'serving' })
  })
  it('adds up without rounding on the way', () => {
    const half = food({ kcal: 10.4, protein: 0.4 })
    expect(total([half, half, half].map((x) => ate(x, at(0)))).kcal).toBeCloseTo(31.2)
    expect(total([])).toEqual({ kcal: 0, protein: 0 })
  })
  it('says the amount in words', () => {
    expect(amountText({ amount: 200, unit: 'g', serving: '1 breast' })).toBe('200 g')
    expect(amountText({ amount: 1, unit: 'serving', serving: '1 scoop' })).toBe('1 scoop')
    expect(amountText({ amount: 1.5, unit: 'serving', serving: '1 scoop' })).toBe('1.5 × 1 scoop')
    expect(amountText({ amount: 1, unit: 'serving', serving: '' })).toBe('')
  })
  it('offers the last amount again, unless the food can no longer be weighed', () => {
    const diary = [ate(f, at(3), { amount: 150, unit: 'g' }), ate(f, at(1), { amount: 200, unit: 'g' })]
    expect(lastAmount(f, diary)).toEqual({ amount: 200, unit: 'g' })
    expect(lastAmount({ ...f, grams: null }, diary)).toEqual({ amount: 1, unit: 'serving' })
    expect(lastAmount(food(), diary)).toEqual({ amount: 1, unit: 'serving' })
  })
})

describe('finding foods', () => {
  it('puts what you eat at this time of day first', () => {
    const [oats, rice, old] = ['Oats', 'Rice', 'Old'].map((name) => food({ name }))
    const diary = [
      ...[1, 2, 3].map((d) => ate(oats, at(d, 7))), ...[1, 2, 3].map((d) => ate(rice, at(d, 19))),
      ...[80, 81, 82, 83, 84].map((d) => ate(old, at(d, 7))),
    ]
    const names = (hour: number) => usualFoods([old, rice, oats], diary, at(0, hour)).map((x) => x.name)
    expect(names(8)).toEqual(['Oats', 'Rice', 'Old'])
    expect(names(18)).toEqual(['Rice', 'Oats', 'Old'])
  })
  it('counts just after midnight as close to just before', () => {
    const [late, noon] = ['Late', 'Noon'].map((name) => food({ name }))
    const diary = [ate(late, at(1, 23)), ate(noon, at(0, 12))]
    expect(usualFoods([noon, late], diary, at(-1, 0))[0].name).toBe('Late')
  })
  it('matches every word, with names that start with it first', () => {
    const names = (q: string) => searchFoods(COMMON_FOODS, q).map((f) => f.name)
    expect(names('egg')[0]).toBe('Egg')
    expect(names('breast chicken cooked')).toContain('Chicken breast, cooked')
    expect(names('zzz')).toEqual([])
  })
})

describe('common foods', () => {
  it('has believable numbers and no repeats', () => {
    expect(new Set(COMMON_FOODS.map((f) => f.id)).size).toBe(COMMON_FOODS.length)
    for (const f of COMMON_FOODS) {
      expect(f.grams, f.name).toBeGreaterThan(0)
      // Pure fat is 9 calories a gram, and protein is 4.
      expect(f.kcal, f.name).toBeLessThanOrEqual((f.grams ?? 0) * 9.1)
      expect(f.protein, f.name).toBeLessThanOrEqual(f.grams ?? 0)
      expect(f.protein * 4, f.name).toBeLessThanOrEqual(f.kcal * 1.2 + 2)
    }
  })
})

describe('targets', () => {
  it('suggests 1.6 g of protein per kg', () => {
    expect(proteinFor({ weight: 180, unit: 'lb' })).toBe(130)
    expect(proteinFor({ weight: 75, unit: 'kg' })).toBe(120)
  })
  it('averages the last 7 full days, skipping today and days with nothing logged', () => {
    const f = food({ kcal: 1000, protein: 100 })
    const diary = [ate(f, at(8)), ate(f, at(7)), ate(f, at(7)), ate(f, at(2)), ate(f, at(0))]
    expect(weekAverage(diary, at(0))).toEqual({ days: 2, kcal: 1500, protein: 150 })
    expect(weekAverage([ate(f, at(0))], at(0))).toBeNull()
  })
})
