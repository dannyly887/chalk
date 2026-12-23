import type { Unit } from '../types'

const KG_PER_LB = 0.45359237

/** Unrounded conversion. The same unit comes back untouched. */
export function convert(weight: number, from: Unit, to: Unit): number {
  if (from === to) return weight
  return from === 'lb' ? weight * KG_PER_LB : weight / KG_PER_LB
}

/** Conversion for a weight you are about to lift: rounded to the nearest half. */
export function convertLoad(weight: number, from: Unit, to: Unit): number {
  return from === to ? weight : Math.round(convert(weight, from, to) * 2) / 2
}

export const fmt = (n: number, digits = 2): string =>
  Number(n.toFixed(digits)).toLocaleString('en-US', { maximumFractionDigits: digits })

/** A stored weight shown in the current unit, without the unit name. */
export const showWeight = (weight: number, from: Unit, to: Unit): string =>
  fmt(convert(weight, from, to), from === to ? 2 : 1)

/** Next multiple of `step` in a direction, so 61 + 2.5 gives 62.5 and not 63.5. */
export function stepTo(value: number, step: number, dir: 1 | -1): number {
  const q = value / step
  const next = dir > 0 ? Math.floor(q + 1e-6) + 1 : Math.ceil(q - 1e-6) - 1
  return Math.max(0, Number((next * step).toFixed(3)))
}

/** How the weight moves for one exercise. */
export interface Loader {
  up(w: number): number
  down(w: number): number
  /** One progression step on top of an exact weight. */
  add(w: number): number
  snap(w: number): number
}

/** Steps by a fixed amount, or through the exact weights a rack has. */
export function loader(step: number, unit: Unit, rack?: { unit: Unit; weights: number[] } | null): Loader {
  if (!rack?.weights.length) {
    return {
      up: (w) => stepTo(w, step, 1),
      down: (w) => stepTo(w, step, -1),
      add: (w) => Number((w + step).toFixed(3)),
      snap: (w) => Number((Math.round(w / step) * step).toFixed(3)),
    }
  }
  const all = rack.weights.map((w) => convertLoad(w, rack.unit, unit)).sort((a, b) => a - b)
  const up = (w: number) => all.find((x) => x > w + 0.01) ?? Math.max(w, all[all.length - 1])
  return {
    up,
    add: up,
    down: (w) => [...all].reverse().find((x) => x < w - 0.01) ?? 0,
    snap: (w) => all.reduce((best, x) => (Math.abs(x - w) < Math.abs(best - w) ? x : best)),
  }
}
