import { namedUuid } from './lib/ids'

export type Unit = 'lb' | 'kg'
export type Side = 'both' | 'left' | 'right'
export type SetKind = 'work' | 'warmup' | 'drop' | 'failure'

export const MUSCLES = [
  'chest', 'back', 'shoulders', 'biceps', 'triceps', 'quads', 'hamstrings', 'glutes', 'adductors', 'calves', 'core',
] as const
export type Muscle = (typeof MUSCLES)[number]

export const EQUIPMENT = ['barbell', 'smith', 'dumbbell', 'machine', 'cable', 'kettlebell', 'band', 'bodyweight'] as const
export type Equipment = (typeof EQUIPMENT)[number]

/** A cable machine's weight stacks, as described in a gym. */
export interface StackSpec {
  unit: Unit
  perPlate: number
  /** Plates on each stack. */
  plates: number
  /** Stamped weight of the add-on for one stack. 0 if there is none. */
  addon: number
}
export interface StackSetup {
  /** 2 means 2:1, so you lift half the stack. */
  ratio: 1 | 2
  handles: 1 | 2
}
export interface StackUse extends StackSetup {
  plates: number
  addon: boolean
}
/** A weight, plus the pin setting it came from if it was entered that way. */
export interface Load {
  weight: number
  unit: Unit
  stack: StackUse | null
}

/**
 * What every stored record carries, so a sync service can be added later.
 * Only the storage layer sets `updatedAt` and `deleted`.
 */
export interface Row {
  /** Always a UUID. */
  id: string
  updatedAt: number
  /** Deleted records stay as markers, so a sync or a merge can't bring them back. */
  deleted: boolean
}

export interface Exercise extends Row {
  name: string
  muscle: Muscle
  equipment: Equipment
  /** Log left and right separately by default. */
  unilateral: boolean
  /** Shown every time the exercise comes up: seat height, grip, cues. */
  note: string
  /** Dumbbells used at once. Missing on exercises saved before this was asked. */
  dumbbells?: 1 | 2
  /** How it was last set up on a stack. null means the weight is typed in directly. */
  stack: StackSetup | null
}

export interface Target {
  sets: number
  repsMin: number
  repsMax: number
  weight: number
  unit: Unit
  /** Reps in reserve. The app stopped asking, but older workouts, routines and backups still carry it. */
  rir: number | null
}

export interface RoutineItem extends Target {
  id: string
  exerciseId: string
  restSec: number
}

export interface Routine extends Row {
  name: string
  items: RoutineItem[]
  position: number
  /** Set on a B version: the routine it takes turns with. */
  alternateOf: string | null
}

/** `weight` is what was lifted, exactly as entered. For left and right it is the weight on that side. */
export interface SetEntry extends Load {
  side: Side
  reps: number
  rir: number | null
  /** When it was logged. null means still to do. */
  doneAt: number | null
}

/** One set: a single entry for both sides, or a left and right pair. */
export interface SetGroup {
  id: string
  kind: SetKind
  entries: SetEntry[]
}

export interface WorkoutItem {
  id: string
  exerciseId: string
  swappedFrom: string | null
  target: Target
  restSec: number
  groups: SetGroup[]
}

export interface Workout extends Row {
  routineId: string | null
  name: string
  gymId: string | null
  startedAt: number
  finishedAt: number | null
  note: string
  items: WorkoutItem[]
}

export interface Gym extends Row {
  name: string
  equipment: Equipment[]
  /** The dumbbells this gym really has. null means any weight. */
  dumbbells: { unit: Unit; weights: number[] } | null
  /** Lets cable and Smith exercises be entered by plate number. */
  stack: StackSpec | null
}

export interface BodyWeight extends Row {
  /** Local calendar day, YYYY-MM-DD. One record per day, with its id made from the day. */
  day: string
  weight: number
  unit: Unit
}

/** What one serving of a food holds. */
export interface Serving {
  name: string
  /** What one serving is called, such as "1 scoop". */
  serving: string
  /** What one serving weighs. null means it can only be counted. */
  grams: number | null
  kcal: number
  protein: number
}
export interface Food extends Row, Serving {}

export type FoodUnit = 'serving' | 'g' | 'oz'
/** Something eaten. It keeps its own copy of the food, so editing the food never changes a past day. */
export interface FoodEntry extends Row, Serving {
  /** Local calendar day, YYYY-MM-DD. */
  day: string
  at: number
  /** null for a quick add. */
  foodId: string | null
  amount: number
  unit: FoodUnit
}

/** A single record. */
export interface Settings extends Row {
  unit: Unit
  step: Record<Unit, number>
  restSec: number
  /** Also rest between the left and right side of a set. */
  restBetweenSides: boolean
  sound: boolean
  vibrate: boolean
  keepAwake: boolean
  /** No longer used. Kept so saved settings and older backups still fit. */
  trackRir: boolean
  gymId: string | null
  /** Daily food targets. Missing or 0 means none. */
  kcalTarget?: number
  proteinTarget?: number
}

export interface Rest {
  endsAt: number
  total: number
}

export const defaultSettings = (): Settings => ({
  id: namedUuid('settings'),
  updatedAt: 0,
  deleted: false,
  unit: 'lb',
  step: { lb: 5, kg: 2.5 },
  restSec: 120,
  restBetweenSides: false,
  sound: true,
  vibrate: true,
  keepAwake: true,
  trackRir: true,
  gymId: namedUuid('gym:home'),
})
