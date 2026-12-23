import {
  EQUIPMENT, type Equipment, type Exercise, type Gym, type StackSetup, type StackSpec, type Muscle, type Routine,
  type RoutineItem, type Unit,
} from '../types'
import { namedUuid } from './ids'

// [name, muscle, equipment, logs left and right separately, note]
type Row = [string, Muscle, Equipment, boolean?, string?]
const L = true
const LIST: Row[] = [
  // Centr 3 (Smith bar, cables, pull-up bar) and adjustable dumbbells. Notes come from the full body plan.
  ['Smith Incline Press', 'chest', 'smith', false, 'Bench at about 30°.'],
  ['Smith Bench Press', 'chest', 'smith', false, 'Bar to lower chest, elbows about 45°.'],
  ['Incline Dumbbell Press', 'chest', 'dumbbell', false, 'Bench at about 30°.'],
  ['Dumbbell Bench Press', 'chest', 'dumbbell'],
  ['Cable Fly', 'chest', 'cable', false, 'Pulleys at shoulder height.'],
  ['Single-Arm Cable Fly', 'chest', 'cable', L],
  ['Smith Overhead Press', 'shoulders', 'smith', false, 'Seated or standing.'],
  ['Dumbbell Shoulder Press', 'shoulders', 'dumbbell'],
  ['Dumbbell Lateral Raise', 'shoulders', 'dumbbell'],
  ['Single-Arm Cable Lateral Raise', 'shoulders', 'cable', L, 'Pulley at hip height.'],
  ['Cable Reverse Fly', 'shoulders', 'cable', false, 'Cross the cables at shoulder height.'],
  ['Cable Face Pull', 'shoulders', 'cable', false, 'Rope. Pull to the eyes, elbows high.'],
  ['Rope Pushdown', 'triceps', 'cable'],
  ['Single-Arm Pushdown', 'triceps', 'cable', L],
  ['Overhead Cable Triceps Extension', 'triceps', 'cable', false, 'Rope, face away from the stack.'],
  ['Overhead Dumbbell Extension', 'triceps', 'dumbbell'],
  ['Weighted Pull-Up', 'back', 'bodyweight', false, 'Weight is what you add on the belt. Zero means body weight only.'],
  ['Smith Bent-Over Row', 'back', 'smith'],
  ['Chest-Supported Dumbbell Row', 'back', 'dumbbell', false, 'Bench on an incline, lie face down.'],
  ['Single-Arm Cable Row', 'back', 'cable', L, 'Pull to the hip, pause 1 sec.'],
  ['Single-Arm Dumbbell Row', 'back', 'dumbbell', L],
  ['Cable Lat Pullover', 'back', 'cable', false, 'High pulley, arms nearly straight.'],
  ['Kneeling Cable Lat Pulldown', 'back', 'cable', false, 'High pulleys.'],
  ['Bayesian Curl', 'biceps', 'cable', L, 'Low pulley, face away, let the arm travel behind you.'],
  ['Curl-Bar Cable Curl', 'biceps', 'cable'],
  ['Dumbbell Hammer Curl', 'biceps', 'dumbbell'],
  ['Dumbbell Curl', 'biceps', 'dumbbell'],
  ['Concentration Curl', 'biceps', 'dumbbell', L],
  ['Smith Back Squat', 'quads', 'smith'],
  ['Smith Front Squat', 'quads', 'smith'],
  ['Dumbbell Goblet Squat', 'quads', 'dumbbell', false, 'Lower for 3 sec once the heaviest dumbbell gets easy.'],
  ['Dumbbell Bulgarian Split Squat', 'quads', 'dumbbell', L, 'Rear foot on the bench.'],
  ['Dumbbell Walking Lunge', 'quads', 'dumbbell', L],
  ['Smith Romanian Deadlift', 'hamstrings', 'smith', false, 'Soft knees, push hips back.'],
  ['Dumbbell Romanian Deadlift', 'hamstrings', 'dumbbell', false, 'Soft knees, push hips back.'],
  ['Single-Leg Dumbbell RDL', 'hamstrings', 'dumbbell', L, 'Hold the frame for balance if needed.'],
  ['Cable Leg Curl', 'hamstrings', 'cable', L, 'Ankle strap, low pulley, face the stack.'],
  ['Cable Pull-Through', 'glutes', 'cable', false, 'Squeeze glutes at the top.'],
  ['Smith Hip Thrust', 'glutes', 'smith'],
  ['Cable Hip Abduction', 'glutes', 'cable', L, 'Ankle strap, low pulley, leg moves away from the stack.'],
  ['Cable Kickback', 'glutes', 'cable', L, 'Ankle strap, low pulley.'],
  ['Cable Hip Adduction', 'adductors', 'cable', L, 'Ankle strap, low pulley, leg moves toward the other leg.'],
  ['Smith Calf Raise', 'calves', 'smith', false, 'Pause 1 sec at the bottom.'],
  ['Single-Leg Dumbbell Calf Raise', 'calves', 'dumbbell', L, 'Stand on a step or plate.'],
  ['Kneeling Cable Crunch', 'core', 'cable'],
  ['Hanging Leg Raise', 'core', 'bodyweight', false, 'Bend the knees if straight legs are too hard.'],
  ['Pallof Press', 'core', 'cable', L, 'Hold 2 sec at full extension.'],
  ['Cable Woodchop', 'core', 'cable', L, 'High to low.'],
  ['Decline Dumbbell Sit-Up', 'core', 'dumbbell'],
  ['Push-Up', 'chest', 'bodyweight'], ['Dip', 'triceps', 'bodyweight'], ['Chin-Up', 'back', 'bodyweight'],
  // For other gyms
  ['Bench Press', 'chest', 'barbell'], ['Incline Bench Press', 'chest', 'barbell'], ['Machine Chest Press', 'chest', 'machine'], ['Pec Deck', 'chest', 'machine'],
  ['Deadlift', 'back', 'barbell'], ['Barbell Row', 'back', 'barbell'], ['Seated Cable Row', 'back', 'cable'], ['Lat Pulldown', 'back', 'machine'], ['Machine Row', 'back', 'machine'],
  ['Overhead Press', 'shoulders', 'barbell'], ['Machine Shoulder Press', 'shoulders', 'machine'], ['Reverse Pec Deck', 'shoulders', 'machine'], ['Single-Arm Kettlebell Press', 'shoulders', 'kettlebell', L],
  ['Barbell Curl', 'biceps', 'barbell'], ['Preacher Curl', 'biceps', 'machine'], ['Band Curl', 'biceps', 'band'],
  ['Close-Grip Bench Press', 'triceps', 'barbell'], ['Skull Crusher', 'triceps', 'barbell'],
  ['Back Squat', 'quads', 'barbell'], ['Front Squat', 'quads', 'barbell'], ['Leg Press', 'quads', 'machine'], ['Hack Squat', 'quads', 'machine'], ['Leg Extension', 'quads', 'machine'],
  ['Romanian Deadlift', 'hamstrings', 'barbell'], ['Lying Leg Curl', 'hamstrings', 'machine'], ['Seated Leg Curl', 'hamstrings', 'machine'],
  ['Hip Thrust', 'glutes', 'barbell'], ['Kettlebell Swing', 'glutes', 'kettlebell'], ['Hip Abduction Machine', 'glutes', 'machine'], ['Hip Adduction Machine', 'adductors', 'machine'],
  ['Standing Calf Raise', 'calves', 'machine'], ['Seated Calf Raise', 'calves', 'machine'], ['Ab Wheel', 'core', 'bodyweight'],
]

// Ids are made from the names, so the same starter record matches on every device.
const exerciseId = (name: string) => namedUuid(`exercise:${name}`)
const base = { updatedAt: 0, deleted: false }

// Exercises that pull both cables at once. The Smith bar always hangs from both stacks.
const BOTH = ['Cable Fly', 'Cable Reverse Fly', 'Kneeling Cable Lat Pulldown']
export const defaultStack = (name: string, equipment: Equipment): StackSetup | null =>
  equipment === 'smith' ? { ratio: 2, handles: 2 } : equipment === 'cable' ? { ratio: 2, handles: BOTH.includes(name) ? 2 : 1 } : null

const ONE_DUMBBELL = new Set([
  'Overhead Dumbbell Extension', 'Dumbbell Goblet Squat',
  'Single-Leg Dumbbell RDL', 'Single-Leg Dumbbell Calf Raise', 'Decline Dumbbell Sit-Up',
].map(exerciseId))
export const dumbbellsFor = (e: Exercise): 1 | 2 => e.dumbbells ?? (ONE_DUMBBELL.has(e.id) ? 1 : 2)

export const seedExercises = (): Exercise[] =>
  LIST.map(([name, muscle, equipment, unilateral = false, note = '']) => ({ id: exerciseId(name), name, muscle, equipment, unilateral, note, stack: defaultStack(name, equipment), ...base }))

/** Every setting on one Bowflex SelectTech 552. */
export const SELECTTECH_552: { unit: Unit; weights: number[] } = {
  unit: 'lb', weights: [5, 7.5, 10, 12.5, 15, 17.5, 20, 22.5, 25, 30, 35, 40, 45, 50, 52.5],
}

/** 16 plates of 10 lb a side, with a 5 lb add-on for each stack (2.5 lb at the handle at 2:1). */
export const CENTR_3: StackSpec = { unit: 'lb', perPlate: 10, plates: 16, addon: 5 }

export const seedGyms = (): Gym[] => [
  { id: namedUuid('gym:home'), name: 'Home gym', equipment: ['smith', 'dumbbell', 'cable', 'bodyweight'], dumbbells: { unit: 'lb', weights: [...SELECTTECH_552.weights] }, stack: { ...CENTR_3 }, ...base },
  { id: namedUuid('gym:full'), name: 'Full gym', equipment: [...EQUIPMENT], dumbbells: null, stack: null, ...base },
]

// Push, pull, legs, upper, lower. Upper and Lower take turns with a B version.
const PLAN: { name: string; alternateOf?: string; items: string[] }[] = [
  { name: 'Push', items: ['Smith Incline Press', 'Cable Fly', 'Smith Overhead Press', 'Dumbbell Lateral Raise', 'Rope Pushdown', 'Overhead Cable Triceps Extension', 'Kneeling Cable Crunch'] },
  { name: 'Pull', items: ['Weighted Pull-Up', 'Smith Bent-Over Row', 'Cable Lat Pullover', 'Cable Reverse Fly', 'Bayesian Curl', 'Dumbbell Hammer Curl', 'Hanging Leg Raise'] },
  { name: 'Legs', items: ['Smith Back Squat', 'Smith Romanian Deadlift', 'Dumbbell Bulgarian Split Squat', 'Smith Calf Raise', 'Cable Hip Adduction', 'Cable Hip Abduction'] },
  { name: 'Upper A', items: ['Smith Incline Press', 'Cable Fly', 'Weighted Pull-Up', 'Smith Bent-Over Row', 'Dumbbell Lateral Raise', 'Overhead Cable Triceps Extension', 'Bayesian Curl', 'Pallof Press'] },
  { name: 'Upper B', alternateOf: 'Upper A', items: ['Smith Bench Press', 'Kneeling Cable Lat Pulldown', 'Chest-Supported Dumbbell Row', 'Cable Face Pull', 'Single-Arm Cable Lateral Raise', 'Rope Pushdown', 'Curl-Bar Cable Curl', 'Cable Woodchop'] },
  { name: 'Lower A', items: ['Smith Romanian Deadlift', 'Smith Back Squat', 'Cable Leg Curl', 'Smith Calf Raise', 'Cable Hip Adduction', 'Cable Hip Abduction'] },
  { name: 'Lower B', alternateOf: 'Lower A', items: ['Dumbbell Walking Lunge', 'Single-Leg Dumbbell RDL', 'Cable Leg Curl', 'Single-Leg Dumbbell Calf Raise', 'Cable Hip Adduction', 'Cable Pull-Through'] },
]
const routineId = (name: string) => namedUuid(`routine:${name}`)

/** Weights start at zero on purpose: only you know them, and after one session they fill in. */
export const starterRoutines = (): Routine[] =>
  PLAN.map(({ name, alternateOf, items }, position) => ({
    id: routineId(name), name, position, alternateOf: alternateOf ? routineId(alternateOf) : null, ...base,
    items: items.map((ex, i): RoutineItem => ({
      id: namedUuid(`routine:${name}:${ex}`), exerciseId: exerciseId(ex), sets: 2,
      // Hanging leg raises have no weight to add, so they get a longer range.
      ...(ex === 'Hanging Leg Raise' ? { repsMin: 8, repsMax: 12 } : { repsMin: 6, repsMax: 8 }),
      weight: 0, unit: 'lb', rir: null,
      // Longer rest on the first lift of the day.
      restSec: i === 0 ? 150 : 90,
    })),
  }))
