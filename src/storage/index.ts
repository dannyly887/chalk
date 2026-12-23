import { indexedDbStorage } from './indexeddb'
import type { Storage } from './types'

/** The one place that decides where data lives. */
export const storage: Storage = indexedDbStorage
export * from './types'
