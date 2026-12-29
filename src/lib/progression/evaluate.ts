import type { BackFeel } from '@/lib/db/schema'
import { MAX_BAND_LEVEL, type ProgressionStatus, type WeightType } from '@/lib/program/types'
import { hasLoad, increaseWeight, reduceWeight, totalReps } from '@/lib/progression/weight'
import { diffDays } from '@/lib/utils'

/** What the progression needs to know about an exercise. */
export interface ProgressionParams {
  repMin: number
  repMax: number
  rirMin: number
  startWeight: number | null
  increment: number
  weightType: WeightType
}

/** One past session of the exercise. */
export interface ProgressionHistoryEntry {
  date: string
  weight: number
  sets: { reps: number; rir: number }[]
  /** Planned (non-extra) sets in that session. */
  targetSets: number
  /** Null: the exercise wasn't rated. */
  techniqueClean: boolean | null
  backFeel: BackFeel | null
}

export interface ProgressionResult {
  status: ProgressionStatus
  suggestedWeight: number | null
  suggestedRepTarget: number
  /** Why: shown next to the suggestion. */
  hint: string
}

/**
 * Days since the exercise was last done → how much of the weight to keep.
 * With one workout a week A and B alternate, so every exercise normally comes
 * back after ~14 days: anything up to three weeks must not count as a break,
 * or the weight could never grow. Practical defaults, not study results
 * (docs/training-system.md).
 */
export const BREAK_STEPS = [
  { minDays: 43, factor: 0.85 },
  { minDays: 22, factor: 0.9 },
] as const

const BACK_FACTOR: Record<BackFeel, number> = { ok: 1, mild: 0.9, pain: 0.8 }

/** Sessions in a row at the same weight without more reps before it goes down. */
const STALL_SESSIONS = 3

const minWeight = (type: WeightType): number => (type === 'band' ? 1 : 0)

const isComplete = (e: ProgressionHistoryEntry): boolean => e.sets.length >= e.targetSets

const reachedTop = (e: ProgressionHistoryEntry, repMax: number): boolean =>
  isComplete(e) && e.sets.every((s) => s.reps >= repMax)

/** A session that counts as one of the two needed to add weight. */
const isReady = (e: ProgressionHistoryEntry, p: ProgressionParams): boolean =>
  reachedTop(e, p.repMax) &&
  e.sets.every((s) => s.rir >= p.rirMin) &&
  e.techniqueClean === true &&
  e.backFeel === 'ok'

const isStalled = (history: ProgressionHistoryEntry[]): boolean => {
  const recent = history.slice(0, STALL_SESSIONS)
  if (recent.length < STALL_SESSIONS) return false
  if (recent.some((e) => !isComplete(e) || e.weight !== recent[0].weight)) return false
  const totals = recent.map((e) => totalReps(e.sets.map((s) => s.reps)))
  return totals.every((t, i) => i === 0 || totals[i - 1] <= t)
}

/**
 * Double progression with a technique gate: reps grow to the top of the range,
 * then the weight goes up, but only after two sessions in a row with clean
 * technique, reps in reserve and a calm back. `history` is newest first.
 */
export const evaluateProgression = (
  params: ProgressionParams,
  history: ProgressionHistoryEntry[],
  today: string,
): ProgressionResult => {
  const { repMin, repMax, rirMin, increment, weightType } = params
  const loaded = hasLoad(weightType) && increment > 0
  const [last, previous] = history

  if (!last) {
    return {
      status: 'first',
      suggestedWeight: params.startWeight,
      suggestedRepTarget: repMin,
      hint: loaded
        ? 'Почни легко: після підходу має лишатися 3–4 повтори в запасі'
        : 'Почни спокійно й стеж за технікою',
    }
  }

  const keep = (status: ProgressionStatus, hint: string, reps?: number): ProgressionResult => ({
    status,
    suggestedWeight: last.weight,
    suggestedRepTarget: reps ?? repMin,
    hint,
  })

  const gap = diffDays(last.date, today)
  const breakStep = BREAK_STEPS.find((s) => gap >= s.minDays)
  const back = last.backFeel ?? 'ok'
  const factor = Math.min(breakStep?.factor ?? 1, BACK_FACTOR[back])

  if (back !== 'ok') {
    return {
      status: 'decrease_weight',
      suggestedWeight: loaded
        ? reduceWeight(last.weight, factor, increment, minWeight(weightType))
        : last.weight,
      suggestedRepTarget: repMin,
      hint:
        back === 'pain'
          ? 'Минулого разу болів поперек: краще заміни вправу або візьми значно легше'
          : 'Минулого разу відчувався поперек, тому легше',
    }
  }

  if (breakStep) {
    return {
      status: 'return',
      suggestedWeight: loaded
        ? reduceWeight(last.weight, factor, increment, minWeight(weightType))
        : last.weight,
      suggestedRepTarget: repMin,
      hint: loaded
        ? `Перерва ${gap} дн.: починаємо трохи легше`
        : `Перерва ${gap} дн.: спокійний вхід, без рекордів`,
    }
  }

  if (!isComplete(last)) return keep('repeat', 'Минулого разу зроблено не всі підходи')

  if (reachedTop(last, repMax)) {
    if (last.sets.some((s) => s.rir < rirMin)) {
      return keep('repeat', 'Повторів достатньо, але запас був замалий', repMax)
    }
    if (last.techniqueClean !== true) {
      return keep('repeat', 'Повторів достатньо, тепер зроби їх із чистою технікою', repMax)
    }
    const twice = previous && previous.weight === last.weight && isReady(previous, params)
    if (!twice) {
      return keep(
        'repeat',
        loaded ? 'Ще раз так само чисто — і додамо вагу' : 'Ще раз так само чисто',
        repMax,
      )
    }
    if (!loaded) {
      return keep('repeat', 'Стало легко: сповільни рух або візьми складніший варіант', repMax)
    }
    if (weightType === 'band' && last.weight >= MAX_BAND_LEVEL) {
      return keep('repeat', 'Найтугіша стрічка: сповільни рух і тримай паузу довше', repMax)
    }
    return {
      status: 'increase_weight',
      suggestedWeight: increaseWeight(last.weight, increment),
      suggestedRepTarget: repMin,
      hint: 'Двічі поспіль верх діапазону з чистою технікою',
    }
  }

  if (loaded && isStalled(history)) {
    return {
      status: 'decrease_weight',
      suggestedWeight: reduceWeight(last.weight, 0.9, increment, minWeight(weightType)),
      suggestedRepTarget: repMin,
      hint: 'Три тренування без зрушень: крок назад, щоб піти далі',
    }
  }

  return keep(
    'add_reps',
    `${loaded ? 'Та сама вага, мета' : 'Мета'}: ${repMax} у кожному підході`,
    Math.min(repMax, Math.max(...last.sets.map((s) => s.reps)) + 1),
  )
}
