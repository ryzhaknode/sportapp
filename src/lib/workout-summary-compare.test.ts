import { describe, expect, it } from 'vitest'
import { compareExerciseResult } from '@/lib/workout-summary-compare'

const sets = (weight: number | null, ...reps: number[]) => reps.map((r) => ({ weight, reps: r }))

describe('compareExerciseResult', () => {
  it('counts more weight with fewer reps as progress', () => {
    expect(
      compareExerciseResult(sets(62.5, 8, 8, 8), sets(60, 12, 12, 12), 'machine', 'reps'),
    ).toEqual({ label: '+2,5 кг', tone: 'good' })
  })

  it('compares reps at the same weight', () => {
    expect(compareExerciseResult(sets(60, 10, 9), sets(60, 9, 8), 'machine', 'reps')).toEqual({
      label: '+2 повтори',
      tone: 'good',
    })
    expect(compareExerciseResult(sets(60, 9, 8), sets(60, 10, 9), 'machine', 'reps')).toEqual({
      label: '−2 повтори',
      tone: 'neutral',
    })
  })

  it('handles seconds, bands, first and skipped exercises', () => {
    expect(compareExerciseResult(sets(null, 35), sets(null, 30), 'bodyweight', 'seconds').label).toBe('+5 с')
    expect(compareExerciseResult(sets(2, 12), sets(1, 20), 'band', 'reps').label).toBe('Тугіша стрічка')
    expect(compareExerciseResult(sets(60, 8), [], 'machine', 'reps').label).toBe('Перший запис')
    expect(compareExerciseResult([], sets(60, 8), 'machine', 'reps').label).toBe('Пропущено')
  })
})
