import { getDb } from '@/lib/db'
import {
  bodyWeightLogs,
  exerciseLogs,
  exercises,
  exerciseSlots,
  programs,
  progressionState,
  restTimers,
  setLogs,
  workoutSessions,
  workoutTemplates,
} from '@/lib/db/schema'
import { ensureSettings } from '@/lib/db/seed-program'

const TABLES = {
  workoutSessions,
  exerciseLogs,
  setLogs,
  progressionState,
  restTimers,
  exerciseSlots,
  workoutTemplates,
  exercises,
  programs,
  bodyWeightLogs,
}

export type SwitchCounts = Record<keyof typeof TABLES, number>

export const countSwitchData = async (): Promise<SwitchCounts> => {
  const db = getDb()
  const entries = await Promise.all(
    Object.entries(TABLES).map(async ([name, table]) => [name, await db.$count(table)] as const),
  )
  return Object.fromEntries(entries) as SwitchCounts
}

/**
 * Deletes every workout and the current program, then seeds the program from
 * src/lib/program/seed.ts. Body weight and settings stay. The deletion is one
 * transaction; the seed after it is repeated on the next app start if it fails.
 */
export const switchProgram = async (): Promise<void> => {
  const db = getDb()
  await db.batch([
    db.update(bodyWeightLogs).set({ sessionId: null }),
    db.delete(restTimers),
    db.delete(setLogs),
    db.delete(exerciseLogs),
    db.delete(workoutSessions),
    db.delete(progressionState),
    db.delete(exerciseSlots),
    db.delete(workoutTemplates),
    db.delete(exercises),
    db.delete(programs),
  ])
  await ensureSettings()
}
