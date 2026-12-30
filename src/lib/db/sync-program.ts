import { asc, eq, inArray, notInArray } from 'drizzle-orm'
import { getDb } from '@/lib/db'
import { exercises, exerciseSlots, workoutTemplates } from '@/lib/db/schema'
import { ensureSettings } from '@/lib/db/seed-program'
import { RIR_MAX, RIR_MIN, SEED_EXERCISES, SEED_WORKOUTS } from '@/lib/program/seed'

export interface SyncResult {
  added: string[]
  removed: string[]
}

type Db = ReturnType<typeof getDb>
type Statement = Parameters<Db['batch']>[0][number]

/** Runs the statements as one transaction in a single request. */
const runAtomically = async (db: Db, statements: Statement[]): Promise<void> => {
  const [first, ...rest] = statements
  if (first) await db.batch([first, ...rest])
}

/**
 * Brings a seeded database in line with src/lib/program/seed.ts without touching
 * workouts. Exercises are matched by name. Slots that stay keep the sets and rep
 * range set by hand; slots that go are archived, so old sessions still show them.
 *
 * Two batches rather than an interactive transaction: Turso drops a transaction
 * that stays open over this many round trips. Safe to run again if the second fails.
 */
export const syncProgram = async (): Promise<SyncResult> => {
  await ensureSettings()
  const db = getDb()
  const result: SyncResult = { added: [], removed: [] }

  const known = new Map((await db.select().from(exercises)).map((e) => [e.name, e.id]))
  const nameByKey = new Map<string, string>()
  await runAtomically(db, [
    ...SEED_EXERCISES.map(({ key, ...values }) => {
      nameByKey.set(key, values.name)
      const id = known.get(values.name)
      return id === undefined
        ? db.insert(exercises).values(values)
        : db.update(exercises).set(values).where(eq(exercises.id, id))
    }),
    // Retired exercises keep their history but are no longer offered as replacements.
    db
      .update(exercises)
      .set({ swapGroup: null })
      .where(notInArray(exercises.name, SEED_EXERCISES.map((e) => e.name))),
  ])

  const [rows, templates, slots] = await Promise.all([
    db.select().from(exercises),
    db
      .select()
      .from(workoutTemplates)
      .where(inArray(workoutTemplates.code, SEED_WORKOUTS.map((w) => w.code))),
    db
      .select({ slot: exerciseSlots, name: exercises.name })
      .from(exerciseSlots)
      .innerJoin(exercises, eq(exercises.id, exerciseSlots.exerciseId))
      .where(eq(exerciseSlots.archived, false))
      .orderBy(asc(exerciseSlots.sortOrder), asc(exerciseSlots.id)),
  ])
  const byName = new Map(rows.map((e) => [e.name, e]))

  const changes: Statement[] = []
  for (const workout of SEED_WORKOUTS) {
    const template = templates.find((t) => t.code === workout.code)
    if (!template) throw new Error(`No workout ${workout.code} in the database`)
    const current = slots.filter((s) => s.slot.workoutTemplateId === template.id)
    const kept = new Set<number>()

    for (const [sortOrder, seed] of workout.slots.entries()) {
      const exercise = byName.get(nameByKey.get(seed.exerciseKey)!)!
      const match = current.find((c) => c.slot.exerciseId === exercise.id)
      if (match) {
        kept.add(match.slot.id)
        changes.push(
          db.update(exerciseSlots).set({ sortOrder }).where(eq(exerciseSlots.id, match.slot.id)),
        )
        continue
      }
      changes.push(
        db.insert(exerciseSlots).values({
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
        }),
      )
      result.added.push(`${workout.code}: ${exercise.name}`)
    }

    for (const { slot, name } of current) {
      if (kept.has(slot.id)) continue
      changes.push(
        db.update(exerciseSlots).set({ archived: true }).where(eq(exerciseSlots.id, slot.id)),
      )
      result.removed.push(`${workout.code}: ${name}`)
    }
  }
  await runAtomically(db, changes)
  return result
}
