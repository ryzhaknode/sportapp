import { and, eq, inArray, notInArray } from 'drizzle-orm'
import { getDb } from '@/lib/db'
import { exercises, exerciseSlots, workoutTemplates } from '@/lib/db/schema'
import { ensureSettings } from '@/lib/db/seed-program'
import { RIR_MAX, RIR_MIN, SEED_EXERCISES, SEED_WORKOUTS } from '@/lib/program/seed'

export interface SyncResult {
  added: string[]
  removed: string[]
}

/**
 * Brings a seeded database in line with src/lib/program/seed.ts without touching
 * workouts. Exercises are matched by name. Slots that stay keep the sets and rep
 * range set by hand; slots that go are archived, so old sessions still show them.
 * Safe to run again.
 */
export const syncProgram = async (): Promise<SyncResult> => {
  await ensureSettings()
  return getDb().transaction(async (tx) => {
    const result: SyncResult = { added: [], removed: [] }

    const known = new Map((await tx.select().from(exercises)).map((e) => [e.name, e]))
    const byKey = new Map<string, typeof exercises.$inferSelect>()
    for (const { key, ...values } of SEED_EXERCISES) {
      const existing = known.get(values.name)
      const [row] = existing
        ? await tx.update(exercises).set(values).where(eq(exercises.id, existing.id)).returning()
        : await tx.insert(exercises).values(values).returning()
      byKey.set(key, row)
    }
    // Retired exercises keep their history but are no longer offered as replacements.
    await tx
      .update(exercises)
      .set({ swapGroup: null })
      .where(notInArray(exercises.id, [...byKey.values()].map((e) => e.id)))

    const templates = await tx
      .select()
      .from(workoutTemplates)
      .where(inArray(workoutTemplates.code, SEED_WORKOUTS.map((w) => w.code)))

    for (const workout of SEED_WORKOUTS) {
      const template = templates.find((t) => t.code === workout.code)
      if (!template) throw new Error(`No workout ${workout.code} in the database`)
      const current = await tx
        .select({ slot: exerciseSlots, name: exercises.name })
        .from(exerciseSlots)
        .innerJoin(exercises, eq(exercises.id, exerciseSlots.exerciseId))
        .where(and(eq(exerciseSlots.workoutTemplateId, template.id), eq(exerciseSlots.archived, false)))
      const kept = new Set<number>()

      for (const [sortOrder, seed] of workout.slots.entries()) {
        const exercise = byKey.get(seed.exerciseKey)!
        const match = current.find((c) => c.slot.exerciseId === exercise.id)
        if (match) {
          kept.add(match.slot.id)
          await tx.update(exerciseSlots).set({ sortOrder }).where(eq(exerciseSlots.id, match.slot.id))
          continue
        }
        await tx.insert(exerciseSlots).values({
          workoutTemplateId: template.id,
          exerciseId: exercise.id,
          sortOrder,
          sets: seed.sets,
          repMin: exercise.repMin!,
          repMax: exercise.repMax!,
          rirMin: RIR_MIN,
          rirMax: RIR_MAX,
          restSec: seed.restSec,
          increment: exercise.increment!,
          optional: seed.optional ?? false,
        })
        result.added.push(`${workout.code}: ${exercise.name}`)
      }

      for (const { slot, name } of current) {
        if (kept.has(slot.id)) continue
        await tx.update(exerciseSlots).set({ archived: true }).where(eq(exerciseSlots.id, slot.id))
        result.removed.push(`${workout.code}: ${name}`)
      }
    }
    return result
  })
}
