import type { Exercise, Load, StackSetup, StackSpec, StackUse, Unit } from '../types'
import { convert, convertLoad, type Loader } from './units'

/** What you actually lift: 2:1 pulleys halve the stack, and both handles pull both stacks. */
export const stackWeight = (u: StackUse, s: StackSpec): number =>
  Number((((u.plates * s.perPlate + (u.addon ? s.addon : 0)) / u.ratio) * u.handles).toFixed(3))

export const stackLoad = (u: StackUse, s: StackSpec): Load => ({ weight: stackWeight(u, s), unit: s.unit, stack: { ...u } })

/** The pin that comes closest to a weight, with the add-on when that lands nearer. */
export function toStack(weight: number, unit: Unit, setup: StackSetup, spec: StackSpec): Load {
  const want = convert(weight, unit, spec.unit)
  let best = stackLoad({ ...setup, plates: 1, addon: false }, spec)
  for (const addon of spec.addon > 0 ? [false, true] : [false])
    for (let plates = 1; plates <= spec.plates; plates++) {
      const l = stackLoad({ ...setup, plates, addon }, spec)
      if (Math.abs(l.weight - want) < Math.abs(best.weight - want) - 1e-6) best = l
    }
  return best
}

/** Back to a plain weight in the current unit. */
export const toPlain = (l: Load, unit: Unit): Load => ({ weight: convertLoad(l.weight, l.unit, unit), unit, stack: null })

const forms = new WeakMap<Load, { was: Load; now: Load }>()
const copyLoad = (l: Load): Load => ({ weight: l.weight, unit: l.unit, stack: l.stack && { ...l.stack } })
/**
 * Rewrites a weight in another unit, or as a plate number. Both round it, so the original is kept:
 * going straight back to the same setup brings it back exactly, unless it was changed in between.
 */
export function reform(e: Load, to: Load) {
  const past = forms.get(e)
  const setup = ({ stack }: Load) => (stack ? `${stack.ratio}:${stack.handles}` : '')
  const back = past && sameLoad(past.now, e) && past.was.unit === to.unit && setup(past.was) === setup(to)
  const was = copyLoad(e)
  const now = copyLoad(back ? past.was : to)
  forms.set(e, { was, now })
  Object.assign(e, copyLoad(now))
}

export const usesStack = (ex: Exercise | undefined): boolean => ex?.equipment === 'cable' || ex?.equipment === 'smith'

export interface Rig { spec: StackSpec; setup: StackSetup }
/** Set when this exercise is entered by plate number at this gym. */
export const rigFor = (ex: Exercise, spec: StackSpec | null | undefined): Rig | null =>
  spec && ex.stack && usesStack(ex) ? { spec, setup: ex.stack } : null

/** One progression step: the next pin, the next dumbbell, or the usual jump. */
export function nextLoad(l: Load, loads: Loader, spec: StackSpec | null): Load {
  if (l.stack && spec) return stackLoad({ ...l.stack, plates: Math.min(spec.plates, l.stack.plates + 1) }, spec)
  return { weight: loads.add(l.weight), unit: l.unit, stack: null }
}
export function sameLoad(a: Load, b: Load): boolean {
  const key = ({ weight, unit, stack }: Load) =>
    JSON.stringify([weight, unit, stack && [stack.plates, stack.ratio, stack.handles, stack.addon]])
  return key(a) === key(b)
}
