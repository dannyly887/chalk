import { fmt, showWeight } from './units'
import type { Exercise, SetEntry, SetGroup, Target, Unit } from '../types'

export const clock = (sec: number): string => {
  const s = Math.max(0, Math.round(sec))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

export function duration(ms: number): string {
  const min = Math.max(1, Math.round(ms / 60000))
  return min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${min % 60} min`
}

const thisYear = (t: number) => new Date(t).getFullYear() === new Date().getFullYear()
export const shortDate = (t: number): string =>
  new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric', ...(thisYear(t) ? {} : { year: 'numeric' }) })
export const longDate = (t: number): string =>
  new Date(t).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', ...(thisYear(t) ? {} : { year: 'numeric' }) })

export const dayKey = (t: number): string => {
  const d = new Date(t)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
export const dayTime = (key: string): number => new Date(`${key}T12:00:00`).getTime()

export function ago(t: number): string {
  const days = Math.round((dayTime(dayKey(Date.now())) - dayTime(dayKey(t))) / 86400000)
  if (days <= 0) return 'today'
  if (days === 1) return 'yesterday'
  return days < 14 ? `${days} days ago` : shortDate(t)
}

export const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1)
export const plural = (n: number, one: string, many = `${one}s`): string => `${fmt(n)} ${n === 1 ? one : many}`

export const repRange = (t: Pick<Target, 'repsMin' | 'repsMax'>): string =>
  t.repsMin === t.repsMax ? String(t.repsMin) : `${t.repsMin}–${t.repsMax}`

export function load(e: Pick<SetEntry, 'weight' | 'unit'>, unit: Unit, ex?: Exercise): string {
  if (ex?.equipment !== 'bodyweight') return showWeight(e.weight, e.unit, unit)
  return e.weight === 0 ? 'BW' : `+${showWeight(e.weight, e.unit, unit)}`
}

/** "135 × 8", or "L 30 × 10 / R 30 × 9". */
export function groupText(g: SetGroup, unit: Unit, ex?: Exercise): string {
  const one = (e: SetEntry) => `${load(e, unit, ex)} × ${e.reps}`
  if (g.entries.length === 1 && g.entries[0].side === 'both') return one(g.entries[0])
  return g.entries.map((e) => `${e.side === 'left' ? 'L' : 'R'} ${one(e)}`).join(' / ')
}

/** The small print of a set: "#8+, RIR 2". */
export const setNote = (e: SetEntry): string => [
  e.stack && `#${e.stack.plates}${e.stack.addon ? '+' : ''}`,
  e.rir !== null && `RIR ${e.rir}${e.rir === 4 ? '+' : ''}`,
].filter(Boolean).join(', ')
