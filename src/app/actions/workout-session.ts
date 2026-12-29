'use server'

import { refresh, revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import type { BackFeel, LegsFeel, SkipReason, WorkoutTemplateCode } from '@/lib/db/schema'
import {
  abandonSession,
  addExtraSet,
  addOptionalExercise,
  adjustRestTimer,
  clearRestTimer,
  completeSet,
  finishWorkoutEarly,
  finishWorkoutSession,
  rateExercise,
  saveSessionNote,
  skipExercise,
  skipSet,
  startWorkoutSession,
  swapExercise,
} from '@/lib/db/workout-sessions'

const revalidateWorkout = () => {
  revalidatePath('/')
  revalidatePath('/workout')
  revalidatePath('/history')
  revalidatePath('/program')
  revalidatePath('/weight')
}

/**
 * For actions called from the open workout page: re-render it in the action's
 * own response instead of a second client `router.refresh()` round trip.
 */
const refreshWorkout = () => {
  revalidateWorkout()
  refresh()
}

export const actionStartWorkout = async (
  code: WorkoutTemplateCode,
  input: { bodyWeightKg: number | null; legsFeel: LegsFeel | null },
) => {
  const sessionId = await startWorkoutSession(code, input)
  revalidateWorkout()
  redirect(`/workout/${sessionId}`)
}

export const actionCompleteSet = async (input: {
  setId: number
  weight: number | null
  reps: number
  rir: number
}) => {
  await completeSet(input)
  refreshWorkout()
}

export const actionSkipSet = async (setId: number, reason: SkipReason) => {
  await skipSet(setId, reason)
  refreshWorkout()
}

export const actionSkipExercise = async (exerciseLogId: number, reason: SkipReason) => {
  await skipExercise(exerciseLogId, reason)
  refreshWorkout()
}

export const actionRateExercise = async (
  exerciseLogId: number,
  rating: { techniqueClean: boolean; backFeel: BackFeel },
) => {
  await rateExercise(exerciseLogId, rating)
  refreshWorkout()
}

export const actionAddExtraSet = async (exerciseLogId: number) => {
  await addExtraSet(exerciseLogId)
  refreshWorkout()
}

export const actionSwapExercise = async (input: {
  exerciseLogId: number
  exerciseId: number
  permanent: boolean
}) => {
  await swapExercise(input)
  refreshWorkout()
}

export const actionAddOptionalExercise = async (sessionId: number, slotId: number) => {
  await addOptionalExercise(sessionId, slotId)
  refreshWorkout()
}

export const actionClearRestTimer = async (sessionId: number) => {
  await clearRestTimer(sessionId)
  refreshWorkout()
}

export const actionAdjustRestTimer = async (sessionId: number, deltaSec: number) => {
  await adjustRestTimer(sessionId, deltaSec)
  refreshWorkout()
}

export const actionFinishWorkout = async (sessionId: number) => {
  const result = await finishWorkoutSession(sessionId)
  revalidateWorkout()
  if (result.ok) redirect(`/workout/${sessionId}/summary`)
  return result
}

export const actionFinishWorkoutEarly = async (sessionId: number) => {
  await finishWorkoutEarly(sessionId)
  revalidateWorkout()
  redirect(`/workout/${sessionId}/summary`)
}

export const actionAbandonSession = async (sessionId: number) => {
  await abandonSession(sessionId)
  revalidateWorkout()
  redirect('/')
}

export const actionSaveSessionNote = async (sessionId: number, note: string) => {
  if (!Number.isInteger(sessionId) || typeof note !== 'string') {
    throw new Error('INVALID_NOTE')
  }
  await saveSessionNote(sessionId, note)
  revalidatePath(`/workout/${sessionId}/summary`)
  revalidatePath('/history')
}
