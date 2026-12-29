/**
 * Demo history for a local database: seven weeks of irregular workouts.
 * Replaces all workouts, so it refuses to touch Turso. Run: npm run seed:mock
 */
import { eq } from 'drizzle-orm'
import { ensureDbMigrated, getDb, isTurso } from '../src/lib/db/index'
import { getTemplateByCode } from '../src/lib/db/program'
import { exerciseLogs, setLogs, type WorkoutTemplateCode, workoutSessions } from '../src/lib/db/schema'
import { switchProgram } from '../src/lib/db/switch-program'
import { formatDateInAppTz } from '../src/lib/utils'

/** Days ago → workout, oldest first. */
const PLAN: [number, WorkoutTemplateCode][] = [
  [47, 'A'], [43, 'B'], [38, 'A'], [35, 'B'], [29, 'A'], [24, 'H'],
  [21, 'B'], [17, 'A'], [12, 'B'], [8, 'A'], [3, 'B'],
]
const START_WEIGHT: Record<string, number> = {
  legs: 60, chest: 35, back: 40, shoulders: 6, core: 10, glutes: 1,
}

const main = async () => {
  if (isTurso()) throw new Error('Демодані — лише для локальної бази')
  await ensureDbMigrated()
  await switchProgram()
  const db = getDb()
  const timesDone = new Map<number, number>()

  for (const [daysAgo, code] of PLAN) {
    const template = await getTemplateByCode(code)
    if (!template) throw new Error(`Template ${code} not found`)
    const started = new Date(Date.now() - daysAgo * 86_400_000)
    const finished = new Date(started.getTime() + 42 * 60_000)
    const [session] = await db
      .insert(workoutSessions)
      .values({
        workoutTemplateId: template.id,
        date: formatDateInAppTz(started),
        startedAt: started.toISOString(),
        finishedAt: finished.toISOString(),
        weekNumber: 1,
        mode: 'normal',
        status: 'completed',
      })
      .returning()

    for (const [sortOrder, slot] of template.slots.filter((s) => !s.optional).entries()) {
      const { exercise } = slot
      const n = timesDone.get(exercise.id) ?? 0
      timesDone.set(exercise.id, n + 1)
      // Three sessions to climb the rep range, a fourth to confirm it, then more weight.
      const stage = n % 4
      const reps = Math.round(slot.repMin + ((slot.repMax - slot.repMin) * Math.min(stage, 2)) / 2)
      const base = START_WEIGHT[exercise.muscleGroup] ?? 10
      const weight =
        exercise.weightType === 'bodyweight' ? null : base + Math.floor(n / 4) * slot.increment
      const [log] = await db
        .insert(exerciseLogs)
        .values({
          sessionId: session.id,
          exerciseSlotId: slot.id,
          exerciseId: exercise.id,
          sortOrder,
          status: 'done',
          techniqueClean: true,
          backFeel: 'ok',
        })
        .returning()
      await db.insert(setLogs).values(
        Array.from({ length: slot.sets }, (_, setIndex) => ({
          exerciseLogId: log.id,
          setIndex,
          weight,
          reps,
          rir: 2,
          status: 'done' as const,
          completedAt: finished.toISOString(),
        })),
      )
    }
  }
  const done = await db.$count(workoutSessions, eq(workoutSessions.status, 'completed'))
  console.log(`✓ Демоісторія: ${done} тренувань`)
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
