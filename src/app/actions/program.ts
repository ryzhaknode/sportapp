'use server'

import { revalidatePath } from 'next/cache'
import { replaceSlotExercise, type SlotPatch, updateExerciseSlot } from '@/lib/db/program'

const inRange = (n: number, min: number, max: number): boolean =>
  Number.isFinite(n) && n >= min && n <= max

const revalidateProgram = () => {
  revalidatePath('/program')
  revalidatePath('/')
}

export const updateSlotAction = async (slotId: number, patch: SlotPatch) => {
  const valid =
    inRange(patch.sets, 1, 8) &&
    inRange(patch.repMin, 1, 300) &&
    inRange(patch.repMax, patch.repMin, 300) &&
    inRange(patch.restSec, 0, 600) &&
    inRange(patch.increment, 0, 50)
  if (!valid) throw new Error('INVALID_SLOT')
  await updateExerciseSlot(slotId, {
    sets: patch.sets,
    repMin: patch.repMin,
    repMax: patch.repMax,
    restSec: patch.restSec,
    increment: patch.increment,
    optional: patch.optional,
  })
  revalidateProgram()
}

export const replaceSlotExerciseAction = async (slotId: number, exerciseId: number) => {
  await replaceSlotExercise(slotId, exerciseId)
  revalidateProgram()
}
