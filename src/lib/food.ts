import { convert, fmt } from './units'
import { dayKey } from './format'
import type { BodyWeight, Food, FoodEntry, FoodUnit, Serving } from '../types'

const GRAMS_PER_OZ = 28.3495
const DAY = 86_400_000
export interface Eaten { kcal: number; protein: number }
export type Amount = Pick<FoodEntry, 'amount' | 'unit'>

const servings = (e: Amount & Pick<FoodEntry, 'grams'>) =>
  (e.unit === 'serving' || !e.grams ? e.amount : (e.amount * (e.unit === 'oz' ? GRAMS_PER_OZ : 1)) / e.grams)

/** Calories and protein, unrounded. Round only to show them, so totals don't drift. */
export const eaten = (e: Amount & Serving): Eaten => {
  const n = servings(e)
  return { kcal: e.kcal * n, protein: e.protein * n }
}
export const total = (entries: (Amount & Serving)[]): Eaten =>
  entries.map(eaten).reduce((a, b) => ({ kcal: a.kcal + b.kcal, protein: a.protein + b.protein }), { kcal: 0, protein: 0 })

/** The same amount of food in another unit, rounded to something you would type. */
export function inUnit(e: Amount & Pick<FoodEntry, 'grams'>, to: FoodUnit): Amount {
  if (!e.grams || e.unit === to) return { amount: e.amount, unit: e.unit }
  const grams = servings(e) * e.grams
  const [size, places] = to === 'g' ? [1, 1] : to === 'oz' ? [GRAMS_PER_OZ, 10] : [e.grams, 100]
  return { amount: Math.round((grams / size) * places) / places || 1, unit: to }
}

/** "200 g", "1 scoop", or "2 × 1 scoop". Empty for a quick add. */
export function amountText(e: Amount & Pick<FoodEntry, 'serving'>): string {
  if (e.unit !== 'serving') return `${fmt(e.amount)} ${e.unit}`
  if (!e.serving) return ''
  return e.amount === 1 ? e.serving : `${fmt(e.amount)} × ${e.serving}`
}

/** The last amount of this food, which is what one tap logs again. */
export function lastAmount(food: Food, diary: FoodEntry[]): Amount {
  const last = diary.findLast((e) => e.foodId === food.id)
  if (!last || (last.unit !== 'serving' && !food.grams)) return { amount: 1, unit: 'serving' }
  return { amount: last.amount, unit: last.unit }
}

/** Your foods, with what you often eat around this time of day first. Recent weeks count more than old ones. */
export function usualFoods(foods: Food[], diary: FoodEntry[], now: number): Food[] {
  const hour = (t: number) => new Date(t).getHours() + new Date(t).getMinutes() / 60
  const score = new Map<string, number>()
  for (const e of diary) {
    if (!e.foodId) continue
    const apart = Math.abs(hour(e.at) - hour(now))
    const near = Math.min(apart, 24 - apart) <= 2
    score.set(e.foodId, (score.get(e.foodId) ?? 0) + 0.5 ** (Math.max(0, now - e.at) / (14 * DAY)) * (near ? 3 : 1))
  }
  return [...foods].sort((a, b) => (score.get(b.id) ?? 0) - (score.get(a.id) ?? 0) || b.updatedAt - a.updatedAt)
}

/** Foods whose name has every word typed. Names that start with it come first. */
export function searchFoods(foods: Food[], text: string): Food[] {
  const q = text.trim().toLowerCase()
  const words = q.split(/[\s,]+/)
  const hits = foods.filter((f) => words.every((w) => f.name.toLowerCase().includes(w)))
  const first = (f: Food) => (f.name.toLowerCase().startsWith(q) ? 0 : 1)
  return hits.sort((a, b) => first(a) - first(b))
}

/** 1.6 g for each kg of body weight, where studies stop finding more muscle from more protein. */
export const proteinFor = (b: Pick<BodyWeight, 'weight' | 'unit'>) => Math.round((convert(b.weight, b.unit, 'kg') * 1.6) / 5) * 5

/** A day's average over the last 7 full days, counting only days with something logged. Today isn't over, so it's left out. */
export function weekAverage(diary: FoodEntry[], now: number): (Eaten & { days: number }) | null {
  const at = new Date(now)
  const keys = Array.from({ length: 7 }, (_, i) => dayKey(new Date(at.getFullYear(), at.getMonth(), at.getDate() - i - 1).getTime()))
  const entries = diary.filter((e) => keys.includes(e.day))
  const days = new Set(entries.map((e) => e.day)).size
  if (!days) return null
  const sum = total(entries)
  return { days, kcal: sum.kcal / days, protein: sum.protein / days }
}
