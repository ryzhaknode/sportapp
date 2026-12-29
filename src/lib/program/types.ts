import type { WorkoutTemplateCode } from '@/lib/db/schema'

export type WeightType =
  | 'barbell'
  | 'dumbbell_per_hand'
  | 'bodyweight_plus'
  | 'cable'
  | 'machine'
  /** No external load: only reps or seconds are logged. */
  | 'bodyweight'
  /** Elastic band: `weight` holds the level, 1–3 (see BAND_LEVELS). */
  | 'band'

export type Measure = 'reps' | 'seconds'

export const BAND_LEVELS = [
  { level: 1, label: 'Легка' },
  { level: 2, label: 'Середня' },
  { level: 3, label: 'Важка' },
] as const

export const MAX_BAND_LEVEL = 3

export interface SeedExercise {
  key: string
  name: string
  muscleGroup: string
  weightType: WeightType
  measure?: Measure
  perSide?: boolean
  cue: string
  /** Exercises of one group can replace each other. */
  swapGroup: string
  repMin: number
  repMax: number
  /** Smallest weight step; 0 for exercises without external load. */
  increment: number
}

export interface SeedSlot {
  exerciseKey: string
  sets: number
  restSec: number
  /** Added to a session by hand, not planned by default. */
  optional?: boolean
}

export interface SeedWorkout {
  code: WorkoutTemplateCode
  slots: SeedSlot[]
}

export type ProgressionStatus =
  | 'first'
  | 'increase_weight'
  | 'add_reps'
  | 'repeat'
  | 'decrease_weight'
  | 'return'

export const PROGRESSION_LABELS: Record<ProgressionStatus, string> = {
  first: 'Перший раз',
  increase_weight: 'Додаємо вагу',
  add_reps: 'Більше повторів',
  repeat: 'Повторити',
  decrease_weight: 'Трохи легше',
  return: 'Після перерви',
}

export const PROGRESSION_TEXT_CLASS: Record<ProgressionStatus, string> = {
  first: 'text-sky-300',
  increase_weight: 'text-emerald-300',
  add_reps: 'text-amber-300',
  repeat: 'text-zinc-300',
  decrease_weight: 'text-orange-300',
  return: 'text-sky-300',
}

export interface WorkoutInfo {
  title: string
  /** Short name for tight places: tabs, badges. */
  short: string
  place: string
}

export const WORKOUT_INFO: Record<WorkoutTemplateCode, WorkoutInfo> = {
  A: { title: 'Тренування A', short: 'A', place: 'Зал' },
  B: { title: 'Тренування B', short: 'B', place: 'Зал' },
  H: { title: 'Удома', short: 'Дім', place: 'Без тренажерів' },
}

export const WORKOUT_CODE_COLORS: Record<WorkoutTemplateCode, string> = {
  A: 'bg-amber-400/15 text-amber-300',
  B: 'bg-sky-400/15 text-sky-300',
  H: 'bg-emerald-400/15 text-emerald-300',
}

export const MUSCLE_LABELS: Record<string, string> = {
  legs: 'Ноги',
  glutes: 'Сідниці',
  chest: 'Груди',
  back: 'Спина',
  shoulders: 'Плечі',
  biceps: 'Біцепс',
  triceps: 'Трицепс',
  core: 'Корпус',
}

/** Muscle groups that get one set less when the legs are tired. */
export const LEG_MUSCLE_GROUPS: readonly string[] = ['legs', 'glutes']
