import { BAND_LEVELS, type Measure, type WeightType } from '@/lib/program/types'

/** Weights are typed by hand and stepped by fractions: keep them free of float noise. */
const clean = (weight: number): number => Math.round(weight * 100) / 100

export const hasLoad = (weightType: WeightType): boolean => weightType !== 'bodyweight'

export const increaseWeight = (weight: number, increment: number): number =>
  clean(weight + increment)

/**
 * Lowers the weight to about `factor` of it in whole increments (at least one),
 * so it stays on the plates the machine has.
 */
export const reduceWeight = (weight: number, factor: number, increment: number, min = 0): number => {
  if (increment <= 0) return weight
  const steps = Math.max(1, Math.round((weight * (1 - factor)) / increment))
  return Math.max(min, clean(weight - steps * increment))
}

const formatNumber = (n: number): string => String(clean(n)).replace('.', ',')

/** Load of a set, e.g. "60 кг", "гантель 12 кг", "середня стрічка"; empty without a load. */
export const formatWeight = (weight: number | null, weightType: WeightType): string => {
  if (weightType === 'bodyweight') return ''
  if (weight === null) return ''
  if (weightType === 'band') {
    const band = BAND_LEVELS.find((b) => b.level === weight) ?? BAND_LEVELS[0]
    return `${band.label.toLowerCase()} стрічка`
  }
  if (weightType === 'bodyweight_plus') {
    return weight === 0 ? 'власна вага' : `+${formatNumber(weight)} кг`
  }
  if (weightType === 'dumbbell_per_hand') return `гантель ${formatNumber(weight)} кг`
  return `${formatNumber(weight)} кг`
}

/** "60 кг × 12, 12, 10", "40, 35 с"; sets with a changed weight are listed separately. */
export const formatSets = (
  sets: { weight: number | null; reps: number | null }[],
  weightType: WeightType,
  measure: Measure,
): string => {
  const unit = measure === 'seconds' ? ' с' : ''
  const groups: { weight: number | null; reps: (number | null)[] }[] = []
  for (const s of sets) {
    const last = groups[groups.length - 1]
    if (last && (last.weight === s.weight || !hasLoad(weightType))) last.reps.push(s.reps)
    else groups.push({ weight: s.weight, reps: [s.reps] })
  }
  return groups
    .map((g) => {
      const load = formatWeight(g.weight, weightType)
      const reps = g.reps.map((r) => r ?? '—').join(', ') + unit
      return load ? `${load} × ${reps}` : reps
    })
    .join(' · ')
}

export const formatRepRange = (
  repMin: number,
  repMax: number,
  measure: Measure,
  perSide: boolean,
): string => {
  const range = repMin === repMax ? `${repMin}` : `${repMin}–${repMax}`
  return `${range}${measure === 'seconds' ? ' с' : ''}${perSide ? ' на бік' : ''}`
}

export const totalReps = (reps: number[]): number => reps.reduce((a, b) => a + b, 0)

export const estimateE1rm = (weight: number, reps: number): number => weight * (1 + reps / 30)
