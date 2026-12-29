'use server'

import { and, asc, eq } from 'drizzle-orm'
import { revalidatePath } from 'next/cache'
import { getDb } from '@/lib/db'
import { updateSettings } from '@/lib/db/settings'
import {
  bodyWeightLogs,
  exerciseLogs,
  exerciseSlots,
  exercises,
  progressionState,
  programs,
  setLogs,
  workoutSessions,
  workoutTemplates,
} from '@/lib/db/schema'

export const updateSettingsAction = async (input: {
  timerSoundEnabled: boolean
  timerVibrationEnabled: boolean
}) => {
  await updateSettings(input)
  revalidatePath('/settings')
}

export const exportDataAction = async () => {
  const db = getDb()
  return {
    exportedAt: new Date().toISOString(),
    programs: await db.select().from(programs),
    exercises: await db.select().from(exercises),
    workoutTemplates: await db.select().from(workoutTemplates),
    exerciseSlots: await db.select().from(exerciseSlots),
    workoutSessions: await db.select().from(workoutSessions),
    exerciseLogs: await db.select().from(exerciseLogs),
    setLogs: await db.select().from(setLogs),
    progressionState: await db.select().from(progressionState),
    bodyWeightLogs: await db.select().from(bodyWeightLogs),
    settings: await import('@/lib/db/settings').then((m) => m.getSettings()),
  }
}

const csvCell = (v: string | number | boolean | null): string => {
  const text = v === null ? '' : String(v)
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

/** One line per done set. */
export const exportCsvAction = async (): Promise<string> => {
  const rows = await getDb()
    .select({
      date: workoutSessions.date,
      workout: workoutTemplates.code,
      exercise: exercises.name,
      set: setLogs.setIndex,
      weight: setLogs.weight,
      reps: setLogs.reps,
      rir: setLogs.rir,
      techniqueClean: exerciseLogs.techniqueClean,
      backFeel: exerciseLogs.backFeel,
    })
    .from(setLogs)
    .innerJoin(exerciseLogs, eq(exerciseLogs.id, setLogs.exerciseLogId))
    .innerJoin(exercises, eq(exercises.id, exerciseLogs.exerciseId))
    .innerJoin(workoutSessions, eq(workoutSessions.id, exerciseLogs.sessionId))
    .innerJoin(workoutTemplates, eq(workoutTemplates.id, workoutSessions.workoutTemplateId))
    .where(and(eq(workoutSessions.status, 'completed'), eq(setLogs.status, 'done')))
    .orderBy(asc(workoutSessions.id), asc(exerciseLogs.sortOrder), asc(setLogs.setIndex))

  return [
    'date,workout,exercise,set,weight,reps_or_seconds,rir,technique_clean,back',
    ...rows.map((r) =>
      [r.date, r.workout, r.exercise, r.set + 1, r.weight, r.reps, r.rir, r.techniqueClean, r.backFeel]
        .map(csvCell)
        .join(','),
    ),
  ].join('\n')
}
