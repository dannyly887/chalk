import { describe, expect, it } from 'vitest'
import { seedExercises, seedGyms, starterRoutines } from '../src/lib/seed'

const exercises = new Map(seedExercises().map((e) => [e.id, e]))
const home = seedGyms()[0]
const plan = starterRoutines()
const week = (names: string[]) => {
  const out: Record<string, number> = {}
  for (const r of plan) if (names.includes(r.name)) for (const i of r.items) {
    const m = exercises.get(i.exerciseId)!.muscle
    out[m] = (out[m] ?? 0) + i.sets
  }
  return out
}

describe('starter split', () => {
  it('uses only gear from the home gym', () => {
    for (const r of plan) for (const i of r.items) {
      const e = exercises.get(i.exerciseId)
      expect(e, `${r.name}: missing exercise`).toBeTruthy()
      expect(home.equipment, `${r.name}: ${e!.name}`).toContain(e!.equipment)
    }
  })
  it('gives every muscle work in both weeks', () => {
    const [a, b] = ['A', 'B'].map((v) => week(['Push', 'Pull', 'Legs', `Upper ${v}`, `Lower ${v}`]))
    console.log('week A', JSON.stringify(a), '\nweek B', JSON.stringify(b))
    for (const w of [a, b]) for (const m of ['chest', 'back', 'shoulders', 'biceps', 'triceps', 'quads', 'hamstrings', 'glutes', 'adductors', 'calves', 'core'])
      expect(w[m] ?? 0, m).toBeGreaterThanOrEqual(4)
  })
})
