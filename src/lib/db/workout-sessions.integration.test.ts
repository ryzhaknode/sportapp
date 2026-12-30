/**
 * DB-backed tests of the workout lifecycle.
 *
 * Uses a libSQL *file* in a temp dir, not ':memory:': @libsql/client's
 * transaction() opens a fresh connection, which for ':memory:' is an empty DB.
 * Vitest isolates modules per file, so the getDb() singleton belongs to this file.
 */
import fs from 'fs'
import os from 'os'
import path from 'path'
import { eq } from 'drizzle-orm'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { ensureDbMigrated, getDb } from '@/lib/db'
import { getTemplateByCode } from '@/lib/db/program'
import {
  bodyWeightLogs,
  exerciseLogs,
  exercises,
  exerciseSlots,
  programs,
  restTimers,
  setLogs,
  settings,
  type WorkoutTemplateCode,
  workoutSessions,
  workoutTemplates,
} from '@/lib/db/schema'
import { ensureSettings } from '@/lib/db/seed-program'
import { syncProgram } from '@/lib/db/sync-program'
import { countSwitchData, switchProgram } from '@/lib/db/switch-program'
import {
  addExtraSet,
  addOptionalExercise,
  completeSet,
  type ExerciseLogRow,
  finishWorkoutEarly,
  finishWorkoutSession,
  getAllExerciseProgress,
  getCompletedSessions,
  getConsistency,
  getNextCode,
  getWorkoutPreviews,
  loadSessionDetail,
  rateExercise,
  skipExercise,
  startWorkoutSession,
  swapExercise,
} from '@/lib/db/workout-sessions'

const DAY_MS = 86_400_000
const BASE_TIME = new Date('2026-01-12T08:00:00.000Z')
const FRESH = { bodyWeightKg: null, legsFeel: 'fresh' as const }

let tmpDir: string

const advanceDays = (days: number) => vi.setSystemTime(Date.now() + days * DAY_MS)

const load = async (id: number) => {
  const detail = await loadSessionDetail(id)
  if (!detail) throw new Error(`session ${id} not found`)
  return detail
}

const doExercise = async (
  ex: ExerciseLogRow,
  weight: number | null,
  reps: number,
  rating: Parameters<typeof rateExercise>[1] = { techniqueClean: true, backFeel: 'ok' },
) => {
  for (const set of ex.sets) await completeSet({ setId: set.id, weight, reps, rir: 2 })
  await rateExercise(ex.id, rating)
}

/** A whole session at the top of every rep range with clean technique. */
const runSession = async (code: WorkoutTemplateCode, weight = 40) => {
  const id = await startWorkoutSession(code, FRESH)
  for (const ex of (await load(id)).exercises) {
    await doExercise(ex, ex.weightType === 'bodyweight' ? null : ex.weightType === 'band' ? 1 : weight, ex.repMax)
  }
  expect(await finishWorkoutSession(id)).toEqual({ ok: true, sessionId: id })
  return id
}

beforeAll(async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(BASE_TIME)
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sportapp-db-test-'))
  process.env.DATABASE_URL = `file:${path.join(tmpDir, 'test.db')}`
  delete process.env.TURSO_DATABASE_URL
  delete process.env.TURSO_AUTH_TOKEN
  delete process.env.SKIP_DB_MIGRATE
  await ensureDbMigrated()
})

afterAll(() => {
  getDb().$client.close()
  vi.useRealTimers()
  fs.rmSync(tmpDir, { recursive: true, force: true })
})

beforeEach(async () => {
  vi.setSystemTime(BASE_TIME)
  const db = getDb()
  for (const table of [
    setLogs, exerciseLogs, workoutSessions, restTimers, bodyWeightLogs,
    exerciseSlots, workoutTemplates, exercises, programs, settings,
  ]) {
    await db.delete(table)
  }
  await ensureSettings()
})

describe('starting', () => {
  it('plans the main exercises only and leaves the extras to be added', async () => {
    const id = await startWorkoutSession('A', { bodyWeightKg: 77.5, legsFeel: 'fresh' })
    const detail = await load(id)
    expect(detail.exercises.map((e) => e.name)).toEqual([
      'Жим ногами',
      'Жим у тренажері на груди',
      'Тяга горизонтального блоку сидячи',
      'Махи гантелями в сторони',
      'Жим Палофа на блоці',
    ])
    expect(detail.exercises.every((e) => e.suggestedStatus === 'first')).toBe(true)
    expect(detail.exercises[0].sets.map((s) => s.weight)).toEqual([null, null, null])

    await addOptionalExercise(id, detail.optional[0].slotId)
    const after = await load(id)
    expect(after.exercises).toHaveLength(6)
    expect(after.optional).toHaveLength(detail.optional.length - 1)
    await expect(addOptionalExercise(id, detail.optional[0].slotId)).rejects.toThrow()

    const weights = await getDb().select().from(bodyWeightLogs)
    expect(weights).toEqual([expect.objectContaining({ weightKg: 77.5, sessionId: id })])
  })

  it('takes one set off leg exercises when the legs are tired; body weight is optional', async () => {
    const detail = await load(await startWorkoutSession('B', { bodyWeightKg: null, legsFeel: 'tired' }))
    expect(detail.exercises.map((e) => e.sets.length)).toEqual([2, 3, 3, 1, 2])
    expect(await getDb().select().from(bodyWeightLogs)).toHaveLength(0)
  })

  it('returns the open session instead of starting another', async () => {
    const id = await startWorkoutSession('A', FRESH)
    expect(await startWorkoutSession('B', FRESH)).toBe(id)
  })
})

describe('queue and consistency', () => {
  it('alternates A and B; home counts for consistency but not for the queue', async () => {
    expect(await getNextCode()).toBe('A')
    await runSession('A')
    expect(await getNextCode()).toBe('B')
    advanceDays(8)
    await runSession('H')
    expect(await getNextCode()).toBe('B')
    advanceDays(40)
    expect(await getNextCode()).toBe('B')
    vi.setSystemTime(BASE_TIME.getTime() + 8 * DAY_MS)
    expect(await getConsistency()).toEqual({ total: 2, weeks: [0, 0, 1, 1] })
    expect((await getCompletedSessions())[0]).toMatchObject({ code: 'H', doneSets: 10 })
  })
})

describe('sets', () => {
  it('starts the rest timer, carries the weight over and allows corrections', async () => {
    const id = await startWorkoutSession('A', FRESH)
    const [press] = (await load(id)).exercises
    await completeSet({ setId: press.sets[0].id, weight: 80, reps: 12, rir: 2 })
    let detail = await load(id)
    expect(detail.restTimer?.endsAt).toBe(new Date(Date.now() + 120_000).toISOString())
    expect(detail.exercises[0].status).toBe('partial')
    expect(detail.exercises[0].sets.map((s) => s.weight)).toEqual([80, 80, 80])

    await getDb().delete(restTimers)
    await completeSet({ setId: press.sets[0].id, weight: 75, reps: 11, rir: 2 })
    detail = await load(id)
    expect(detail.restTimer).toBeNull()
    expect(detail.exercises[0].sets.map((s) => s.weight)).toEqual([75, 80, 80])
  })

  it('finishing early keeps what was done', async () => {
    const id = await startWorkoutSession('A', FRESH)
    const { exercises: exs } = await load(id)
    await completeSet({ setId: exs[0].sets[0].id, weight: 80, reps: 12, rir: 2 })
    await skipExercise(exs[1].id, 'equipment_busy')
    expect((await finishWorkoutSession(id)).ok).toBe(false)
    expect((await finishWorkoutEarly(id)).ok).toBe(true)
    const { exercises: after } = await load(id)
    expect(after.map((e) => e.status)).toEqual(['done', 'skipped', 'skipped', 'skipped', 'skipped'])
    expect((await getAllExerciseProgress()).map((p) => p.exercise.name)).toEqual(['Жим ногами'])
  })

  it('an extra set reopens the exercise', async () => {
    const id = await startWorkoutSession('A', FRESH)
    const [ex] = (await load(id)).exercises
    await doExercise(ex, 80, 10)
    await addExtraSet(ex.id)
    expect((await load(id)).exercises[0]).toMatchObject({ status: 'partial' })
  })
})

describe('progression', () => {
  it('adds weight after two clean sessions of the exercise, even a week apart from B', async () => {
    const press = async () =>
      (await getWorkoutPreviews()).find((p) => p.code === 'A')!.exercises[0]
    await runSession('A', 80)
    expect(await press()).toMatchObject({ status: 'repeat', suggestedWeight: 80 })
    advanceDays(7)
    await runSession('B')
    advanceDays(7)
    await runSession('A', 80)
    expect(await press()).toMatchObject({ status: 'increase_weight', suggestedWeight: 85 })
    advanceDays(14)
    const next = await load(await startWorkoutSession('A', FRESH))
    expect(next.exercises[0].sets.map((s) => [s.weight, s.reps])).toEqual([[85, 10], [85, 10], [85, 10]])
    expect(next.exercises[0].lastResult).toBe('80 кг × 12, 12, 12')
  })
})

describe('swapping', () => {
  it('for today keeps the program and gives the replacement its own history', async () => {
    const first = await runSession('A')
    expect(first).toBeGreaterThan(0)
    advanceDays(3)
    const id = await startWorkoutSession('A', FRESH)
    const row = (await load(id)).exercises[2]
    const other = row.swapOptions.find((o) => o.name === 'Тяга з опорою грудьми')!
    await swapExercise({ exerciseLogId: row.id, exerciseId: other.exerciseId, permanent: false })
    const swapped = (await load(id)).exercises[2]
    expect(swapped).toMatchObject({ name: other.name, suggestedStatus: 'first', lastResult: null })
    expect((await getTemplateByCode('A'))!.slots[2].exercise.name).toBe(row.name)

    await completeSet({ setId: swapped.sets[0].id, weight: 30, reps: 10, rir: 2 })
    await expect(
      swapExercise({ exerciseLogId: row.id, exerciseId: row.exerciseId, permanent: false }),
    ).rejects.toThrow('EXERCISE_ALREADY_STARTED')
  })

  it('for good changes the program; other groups are refused', async () => {
    const id = await startWorkoutSession('A', FRESH)
    const { exercises: exs } = await load(id)
    const carry = exs[4].swapOptions.find((o) => o.name === 'Прогулянка з гантеллю в одній руці')!
    await swapExercise({ exerciseLogId: exs[4].id, exerciseId: carry.exerciseId, permanent: true })
    expect((await load(id)).exercises[4]).toMatchObject({ measure: 'seconds', repMin: 20, repMax: 40 })
    expect((await getTemplateByCode('A'))!.slots[4]).toMatchObject({ repMin: 20, repMax: 40 })
    await expect(
      swapExercise({ exerciseLogId: exs[0].id, exerciseId: carry.exerciseId, permanent: false }),
    ).rejects.toThrow('INVALID_SWAP')
  })
})

describe('switchProgram', () => {
  it('removes workouts and the old program, keeps body weight and settings', async () => {
    const db = getDb()
    const id = await startWorkoutSession('A', { bodyWeightKg: 77.5, legsFeel: 'fresh' })
    await db.insert(bodyWeightLogs).values({ date: '2026-01-01', weightKg: 76, createdAt: 'x' })
    await db.update(settings).set({ timerSoundEnabled: false }).where(eq(settings.id, 1))
    await db.update(programs).set({ name: 'Стара програма' })
    expect((await load(id)).exercises).toHaveLength(5)
    expect(await countSwitchData()).toMatchObject({ workoutSessions: 1, bodyWeightLogs: 2 })

    await switchProgram()

    expect(await countSwitchData()).toMatchObject({
      workoutSessions: 0, exerciseLogs: 0, setLogs: 0, bodyWeightLogs: 2, programs: 1,
    })
    const weights = await db.select().from(bodyWeightLogs)
    expect(weights.map((w) => [w.weightKg, w.sessionId])).toEqual([[77.5, null], [76, null]])
    expect((await db.select().from(programs))[0].name).not.toBe('Стара програма')
    expect((await ensureSettings()).timerSoundEnabled).toBe(false)
    expect(await getWorkoutPreviews()).toHaveLength(3)
  })
})

describe('syncProgram', () => {
  it('applies the seed, archives what left and keeps history and manual changes', async () => {
    const db = getDb()
    // A database from before the change: home had a side plank, no band row.
    const home = (await getTemplateByCode('H'))!
    const row = home.slots.find((s) => s.exercise.name === 'Тяга довгої резинки сидячи')!
    const [plank] = await db
      .insert(exercises)
      .values({ name: 'Бічна планка', muscleGroup: 'core', weightType: 'bodyweight', measure: 'seconds', swapGroup: 'core' })
      .returning()
    await db.update(exerciseSlots).set({ exerciseId: plank.id }).where(eq(exerciseSlots.id, row.id))
    await db.delete(exercises).where(eq(exercises.id, row.exerciseId))
    const pushUp = home.slots.find((s) => s.exercise.name === 'Віджимання')!
    await db.update(exerciseSlots).set({ sets: 4 }).where(eq(exerciseSlots.id, pushUp.id))
    const session = await runSession('H')

    expect(await syncProgram()).toEqual({
      added: ['H: Тяга довгої резинки сидячи'],
      removed: ['H: Бічна планка'],
    })
    expect(await syncProgram()).toEqual({ added: [], removed: [] })

    const after = (await getTemplateByCode('H'))!.slots
    expect(after.map((s) => s.exercise.name)).toEqual([
      ...home.slots.map((s) => s.exercise.name),
    ])
    expect(after.find((s) => s.id === pushUp.id)!.sets).toBe(4)
    const old = await load(session)
    expect(old.exercises.map((e) => e.name)).toContain('Бічна планка')
    expect((await getAllExerciseProgress()).map((p) => p.exercise.name)).toContain('Бічна планка')

    advanceDays(1)
    const gym = await load(await startWorkoutSession('A', FRESH))
    expect(gym.exercises.flatMap((e) => e.swapOptions.map((o) => o.name))).not.toContain('Бічна планка')
  })
})
