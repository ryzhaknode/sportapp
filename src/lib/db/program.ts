import { and, asc, eq, inArray } from 'drizzle-orm'
import { getDb } from '@/lib/db'
import { ensureProgramSeeded } from '@/lib/db/seed-program'
import {
  exerciseSlots,
  exercises,
  type Exercise,
  type ExerciseSlot,
  type WorkoutTemplate,
  type WorkoutTemplateCode,
  workoutTemplates,
} from '@/lib/db/schema'
import { WORKOUT_CODES } from '@/lib/program/schedule'

export interface SlotWithExercise extends ExerciseSlot {
  exercise: Exercise
}

export interface TemplateWithSlots extends WorkoutTemplate {
  /** Every active slot, optional ones included, in program order. */
  slots: SlotWithExercise[]
}

export const getAllTemplates = async (): Promise<TemplateWithSlots[]> => {
  const db = getDb()
  const programId = await ensureProgramSeeded()
  const templates = await db
    .select()
    .from(workoutTemplates)
    .where(
      and(
        eq(workoutTemplates.programId, programId),
        inArray(workoutTemplates.code, [...WORKOUT_CODES]),
      ),
    )
    .orderBy(asc(workoutTemplates.sortOrder))
  if (templates.length === 0) return []

  const rows = await db
    .select({ slot: exerciseSlots, exercise: exercises })
    .from(exerciseSlots)
    .innerJoin(exercises, eq(exercises.id, exerciseSlots.exerciseId))
    .where(
      and(
        inArray(
          exerciseSlots.workoutTemplateId,
          templates.map((t) => t.id),
        ),
        eq(exerciseSlots.archived, false),
      ),
    )
    .orderBy(asc(exerciseSlots.sortOrder), asc(exerciseSlots.id))

  return templates.map((template) => ({
    ...template,
    slots: rows
      .filter((r) => r.slot.workoutTemplateId === template.id)
      .map((r) => ({ ...r.slot, exercise: r.exercise })),
  }))
}

export const getTemplateByCode = async (
  code: WorkoutTemplateCode,
): Promise<TemplateWithSlots | null> =>
  (await getAllTemplates()).find((t) => t.code === code) ?? null

export const getExerciseById = async (id: number): Promise<Exercise | null> => {
  const rows = await getDb().select().from(exercises).where(eq(exercises.id, id)).limit(1)
  return rows[0] ?? null
}

/** Exercises that can stand in for one another, by swap group. */
export const getSwapGroups = async (): Promise<Map<string, Exercise[]>> => {
  const groups = new Map<string, Exercise[]>()
  for (const ex of await getDb().select().from(exercises).orderBy(asc(exercises.id))) {
    if (!ex.swapGroup) continue
    groups.set(ex.swapGroup, [...(groups.get(ex.swapGroup) ?? []), ex])
  }
  return groups
}

export type SlotPatch = Pick<
  ExerciseSlot,
  'sets' | 'repMin' | 'repMax' | 'restSec' | 'increment' | 'optional'
>

export const updateExerciseSlot = async (slotId: number, patch: SlotPatch) => {
  await getDb().update(exerciseSlots).set(patch).where(eq(exerciseSlots.id, slotId))
}

/**
 * Puts another exercise of the same swap group into the slot for good. Sets and
 * rest stay; the rep range and weight step come from the new exercise.
 */
export const replaceSlotExercise = async (slotId: number, exerciseId: number) => {
  const db = getDb()
  const [current] = await db
    .select({ slot: exerciseSlots, exercise: exercises })
    .from(exerciseSlots)
    .innerJoin(exercises, eq(exercises.id, exerciseSlots.exerciseId))
    .where(eq(exerciseSlots.id, slotId))
    .limit(1)
  const next = await getExerciseById(exerciseId)
  if (!current || !next || !next.swapGroup || next.swapGroup !== current.exercise.swapGroup) {
    throw new Error('INVALID_SWAP')
  }
  await db
    .update(exerciseSlots)
    .set({
      exerciseId,
      repMin: next.repMin ?? current.slot.repMin,
      repMax: next.repMax ?? current.slot.repMax,
      increment: next.increment ?? current.slot.increment,
      startWeight: null,
    })
    .where(eq(exerciseSlots.id, slotId))
}
