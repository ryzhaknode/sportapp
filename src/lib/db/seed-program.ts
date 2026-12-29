import { eq } from 'drizzle-orm'
import { getDb } from '@/lib/db'
import {
  exerciseSlots,
  exercises,
  programs,
  settings,
  workoutTemplates,
} from '@/lib/db/schema'
import { PROGRAM_NAME, RIR_MAX, RIR_MIN, SEED_EXERCISES, SEED_WORKOUTS } from '@/lib/program/seed'
import { todayInAppTz } from '@/lib/utils'

export const ensureProgramSeeded = async (): Promise<number> => {
  const db = getDb()
  const existing = await db.select().from(programs).limit(1)
  if (existing[0]) return existing[0].id

  const [program] = await db.insert(programs).values({ name: PROGRAM_NAME }).returning()

  const exerciseByKey = new Map<string, typeof exercises.$inferSelect>()
  for (const { key, ...values } of SEED_EXERCISES) {
    const [row] = await db.insert(exercises).values(values).returning()
    exerciseByKey.set(key, row)
  }

  for (const [wi, workout] of SEED_WORKOUTS.entries()) {
    const [template] = await db
      .insert(workoutTemplates)
      .values({ programId: program.id, code: workout.code, sortOrder: wi })
      .returning()

    await db.insert(exerciseSlots).values(
      workout.slots.map((slot, si) => {
        const exercise = exerciseByKey.get(slot.exerciseKey)
        if (!exercise) throw new Error(`Unknown exercise in seed: ${slot.exerciseKey}`)
        return {
          workoutTemplateId: template.id,
          exerciseId: exercise.id,
          sortOrder: si,
          sets: slot.sets,
          repMin: exercise.repMin!,
          repMax: exercise.repMax!,
          rirMin: RIR_MIN,
          rirMax: RIR_MAX,
          restSec: slot.restSec,
          startWeight: null,
          increment: exercise.increment!,
          optional: slot.optional ?? false,
        }
      }),
    )
  }

  return program.id
}

export const ensureSettings = async () => {
  const db = getDb()
  const programId = await ensureProgramSeeded()
  const rows = await db.select().from(settings).limit(1)

  if (rows[0]) {
    if (rows[0].programId !== programId) {
      await db.update(settings).set({ programId }).where(eq(settings.id, rows[0].id))
    }
    return rows[0]
  }

  await db
    .insert(settings)
    .values({ id: 1, programStartDate: todayInAppTz(), programId })
    .onConflictDoNothing()

  const created = await db.select().from(settings).where(eq(settings.id, 1)).limit(1)
  return created[0]
}
