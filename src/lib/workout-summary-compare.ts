import type { Measure, WeightType } from '@/lib/program/types'
import { hasLoad, totalReps } from '@/lib/progression/weight'
import { pluralUk } from '@/lib/utils'

interface SetResult {
  weight: number | null
  reps: number | null
}

export interface ExerciseComparison {
  label: string
  tone: 'good' | 'neutral'
}

const topWeight = (sets: SetResult[]): number => Math.max(0, ...sets.map((s) => s.weight ?? 0))
const total = (sets: SetResult[]): number => totalReps(sets.map((s) => s.reps ?? 0))

/**
 * How today compares with last time. Weight is compared first: fewer reps with
 * more weight is progress. A weaker day is stated plainly, not coloured as a failure.
 */
export const compareExerciseResult = (
  done: SetResult[],
  previous: SetResult[],
  weightType: WeightType,
  measure: Measure,
): ExerciseComparison => {
  if (done.length === 0) return { label: 'Пропущено', tone: 'neutral' }
  if (previous.length === 0) return { label: 'Перший запис', tone: 'neutral' }

  if (hasLoad(weightType)) {
    const diff = Math.round((topWeight(done) - topWeight(previous)) * 100) / 100
    if (diff !== 0) {
      if (weightType === 'band') {
        return diff > 0
          ? { label: 'Тугіша стрічка', tone: 'good' }
          : { label: 'Легша стрічка', tone: 'neutral' }
      }
      const kg = String(Math.abs(diff)).replace('.', ',')
      return { label: `${diff > 0 ? '+' : '−'}${kg} кг`, tone: diff > 0 ? 'good' : 'neutral' }
    }
  }

  const diff = total(done) - total(previous)
  if (diff === 0) return { label: 'Як минулого разу', tone: 'neutral' }
  const n = Math.abs(diff)
  const unit = measure === 'seconds' ? 'с' : pluralUk(n, 'повтор', 'повтори', 'повторів')
  return { label: `${diff > 0 ? '+' : '−'}${n} ${unit}`, tone: diff > 0 ? 'good' : 'neutral' }
}
