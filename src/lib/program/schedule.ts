import type { WorkoutTemplateCode } from '@/lib/db/schema'
import { diffDays } from '@/lib/utils'

export const WORKOUT_CODES: readonly WorkoutTemplateCode[] = ['A', 'B', 'H']

export const isWorkoutCode = (v: unknown): v is WorkoutTemplateCode =>
  WORKOUT_CODES.includes(v as WorkoutTemplateCode)

/**
 * Gym workouts take turns whenever they happen: no weekdays, no weeks, nothing
 * to catch up on. `lastGymCode` is the last completed A or B; home workouts
 * don't move the queue.
 */
export const getNextWorkoutCode = (lastGymCode: WorkoutTemplateCode | null): 'A' | 'B' =>
  lastGymCode === 'A' ? 'B' : 'A'

export const CONSISTENCY_WEEKS = 4

/**
 * Workouts per 7-day block of the last four weeks, oldest block first; the last
 * block ends today. A rolling window, so one missed week never resets anything.
 */
export const countByRecentWeek = (dates: string[], today: string): number[] => {
  const weeks = Array<number>(CONSISTENCY_WEEKS).fill(0)
  for (const date of dates) {
    const block = Math.floor(diffDays(date, today) / 7)
    if (block >= 0 && block < CONSISTENCY_WEEKS) weeks[CONSISTENCY_WEEKS - 1 - block] += 1
  }
  return weeks
}
