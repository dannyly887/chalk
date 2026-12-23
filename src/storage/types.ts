import type { BodyWeight, Exercise, Food, FoodEntry, Gym, Rest, Routine, Settings, Workout } from '../types'

/** Records that belong to the person. These are what a backup holds and a sync would send. */
export interface Tables {
  exercises: Exercise
  routines: Routine
  workouts: Workout
  gyms: Gym
  bodyweights: BodyWeight
  foods: Food
  diary: FoodEntry
  settings: Settings
}
export type TableName = keyof Tables
export const TABLES: TableName[] = ['exercises', 'routines', 'workouts', 'gyms', 'bodyweights', 'foods', 'diary', 'settings']
/** Added in database version 2. Backups made before that don't have them. */
export const FOOD_TABLES: TableName[] = ['foods', 'diary']
export type Data = { [K in TableName]: Tables[K][] }
export const emptyData = (): Data => ({
  exercises: [], routines: [], workouts: [], gyms: [], bodyweights: [], foods: [], diary: [], settings: [],
})

/** State that belongs to this phone only and never leaves it. */
export interface Local {
  /** The workout in progress. It becomes a record when it is finished. */
  active: Workout
  rest: Rest
  lastExportAt: number
}

/** Chalk is open somewhere else, on an older version. */
export class StorageBusy extends Error {}

/**
 * Everything the app may do with stored data. Screens go through the store, and the store
 * goes through this. To add cloud sync, wrap or replace the implementation in `index.ts`.
 */
export interface Storage {
  /** Every record, including ones marked deleted. */
  load(): Promise<{ data: Data; local: Partial<Local> }>
  /** Stamps `updatedAt`, writes, and returns the rows as saved. */
  save<K extends TableName>(table: K, rows: Tables[K][]): Promise<Tables[K][]>
  /** Marks a record deleted. It is never erased. */
  remove(table: TableName, id: string): Promise<void>
  setLocal<K extends keyof Local>(key: K, value: Local[K] | null): Promise<void>
  /** Files the workout and clears the one in progress, both or neither. */
  finishWorkout(workout: Workout): Promise<Workout>
  /**
   * All or nothing. `merge` takes rows that are new or newer than ours and leaves settings alone.
   * `replace` makes our data match the file and marks everything else deleted.
   */
  importData(data: Data, mode: 'merge' | 'replace'): Promise<void>
}
