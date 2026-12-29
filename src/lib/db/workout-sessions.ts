import { and, asc, desc, eq, gte, inArray, sql } from 'drizzle-orm'
import { getDb } from '@/lib/db'
import { logBodyWeightForSession } from '@/lib/db/body-weight'
import { getAllTemplates, getExerciseById, replaceSlotExercise } from '@/lib/db/program'
import {
  type BackFeel,
  type Exercise,
  type ExerciseSlot,
  exerciseLogs,
  exerciseSlots,
  exercises,
  type LegsFeel,
  restTimers,
  setLogs,
  type SkipReason,
  type WorkoutSession,
  type WorkoutTemplateCode,
  workoutSessions,
  workoutTemplates,
} from '@/lib/db/schema'
import {
  evaluateProgression,
  type ProgressionParams,
  type ProgressionResult,
} from '@/lib/progression/evaluate'
import {
  doneSets,
  type ExerciseHistory,
  groupHistoryByExercise,
  performedEntries,
  prefillSetValues,
  toProgressionHistory,
} from '@/lib/progression/history'
import { estimateE1rm, formatSets, hasLoad, totalReps } from '@/lib/progression/weight'
import { CONSISTENCY_WEEKS, countByRecentWeek, getNextWorkoutCode } from '@/lib/program/schedule'
import {
  LEG_MUSCLE_GROUPS,
  type Measure,
  type ProgressionStatus,
  type WeightType,
} from '@/lib/program/types'
import { formatDateLocal, parseLocalDate, todayInAppTz } from '@/lib/utils'

const nowIso = (): string => new Date().toISOString()

export interface SetLogRow {
  id: number
  setIndex: number
  weight: number | null
  reps: number | null
  rir: number | null
  status: 'pending' | 'done' | 'skipped'
  isExtra: boolean
}

export interface SwapOption {
  exerciseId: number
  name: string
  /** Last result with this exercise, if there is one. */
  lastResult: string | null
}

export interface ExerciseLogRow {
  id: number
  slotId: number
  exerciseId: number
  status: 'pending' | 'done' | 'partial' | 'skipped'
  suggestedWeight: number | null
  suggestedStatus: ProgressionStatus
  hint: string
  name: string
  cue: string | null
  muscleGroup: string
  weightType: WeightType
  measure: Measure
  perSide: boolean
  repMin: number
  repMax: number
  rirMin: number
  rirMax: number
  increment: number
  restSec: number
  techniqueClean: boolean | null
  backFeel: BackFeel | null
  lastResult: string | null
  sets: SetLogRow[]
  swapOptions: SwapOption[]
}

export interface OptionalExercise {
  slotId: number
  name: string
  sets: number
}

export interface SessionDetail {
  session: WorkoutSession
  templateCode: WorkoutTemplateCode
  exercises: ExerciseLogRow[]
  /** Extras of this workout that aren't in the session yet. */
  optional: OptionalExercise[]
  restTimer: { endsAt: string } | null
}

/** Rep range and weight step of the exercise done in a slot, which may be a replacement. */
export const paramsFor = (slot: ExerciseSlot, exercise: Exercise): ProgressionParams => {
  const own = slot.exerciseId === exercise.id
  return {
    repMin: own ? slot.repMin : (exercise.repMin ?? slot.repMin),
    repMax: own ? slot.repMax : (exercise.repMax ?? slot.repMax),
    rirMin: slot.rirMin,
    startWeight: own ? slot.startWeight : null,
    increment: own ? slot.increment : (exercise.increment ?? slot.increment),
    weightType: exercise.weightType,
  }
}

/** Completed history of the given exercises in one query. */
export const loadExerciseHistory = async (exerciseIds: number[]): Promise<ExerciseHistory> => {
  if (exerciseIds.length === 0) return new Map()
  const rows = await getDb()
    .select({
      sessionId: workoutSessions.id,
      date: workoutSessions.date,
      logId: exerciseLogs.id,
      exerciseId: sql<number>`${exerciseLogs.exerciseId}`,
      logStatus: exerciseLogs.status,
      techniqueClean: exerciseLogs.techniqueClean,
      backFeel: exerciseLogs.backFeel,
      set: {
        setIndex: setLogs.setIndex,
        weight: setLogs.weight,
        reps: setLogs.reps,
        rir: setLogs.rir,
        status: setLogs.status,
        isExtra: setLogs.isExtra,
      },
    })
    .from(workoutSessions)
    .innerJoin(exerciseLogs, eq(exerciseLogs.sessionId, workoutSessions.id))
    .leftJoin(setLogs, eq(setLogs.exerciseLogId, exerciseLogs.id))
    .where(
      and(
        inArray(exerciseLogs.exerciseId, [...new Set(exerciseIds)]),
        eq(workoutSessions.status, 'completed'),
      ),
    )
    .orderBy(
      desc(workoutSessions.finishedAt),
      asc(workoutSessions.id),
      asc(exerciseLogs.id),
      asc(setLogs.setIndex),
    )

  return groupHistoryByExercise(rows)
}

export const progressionFor = (
  history: ExerciseHistory,
  slot: ExerciseSlot,
  exercise: Exercise,
): ProgressionResult =>
  evaluateProgression(
    paramsFor(slot, exercise),
    toProgressionHistory(history.get(exercise.id) ?? []),
    todayInAppTz(),
  )

const lastResultOf = (history: ExerciseHistory, exercise: Exercise): string | null => {
  const [last] = performedEntries(history.get(exercise.id) ?? [])
  return last ? formatSets(doneSets(last), exercise.weightType, exercise.measure) : null
}

/** Last completed gym workout: home sessions don't move the A/B queue. */
export const getLastGymCode = async (): Promise<WorkoutTemplateCode | null> => {
  const rows = await getDb()
    .select({ code: workoutTemplates.code })
    .from(workoutSessions)
    .innerJoin(workoutTemplates, eq(workoutTemplates.id, workoutSessions.workoutTemplateId))
    .where(
      and(eq(workoutSessions.status, 'completed'), inArray(workoutTemplates.code, ['A', 'B'])),
    )
    .orderBy(desc(workoutSessions.finishedAt))
    .limit(1)
  return rows[0]?.code ?? null
}

export const getNextCode = async () => getNextWorkoutCode(await getLastGymCode())

export interface Consistency {
  total: number
  /** Workouts per 7-day block, oldest first. */
  weeks: number[]
}

export const getConsistency = async (): Promise<Consistency> => {
  const today = todayInAppTz()
  const from = parseLocalDate(today)
  from.setDate(from.getDate() - CONSISTENCY_WEEKS * 7 + 1)
  const rows = await getDb()
    .select({ date: workoutSessions.date })
    .from(workoutSessions)
    .where(
      and(eq(workoutSessions.status, 'completed'), gte(workoutSessions.date, formatDateLocal(from))),
    )
  const weeks = countByRecentWeek(
    rows.map((r) => r.date),
    today,
  )
  return { total: weeks.reduce((a, b) => a + b, 0), weeks }
}

/** Completed sessions of today by workout. */
export const getCompletedToday = async (): Promise<
  Partial<Record<WorkoutTemplateCode, number>>
> => {
  const rows = await getDb()
    .select({ id: workoutSessions.id, code: workoutTemplates.code })
    .from(workoutSessions)
    .innerJoin(workoutTemplates, eq(workoutTemplates.id, workoutSessions.workoutTemplateId))
    .where(and(eq(workoutSessions.date, todayInAppTz()), eq(workoutSessions.status, 'completed')))
  return Object.fromEntries(rows.map((r) => [r.code, r.id]))
}

export const getInProgressSession = async (): Promise<WorkoutSession | null> => {
  const rows = await getDb()
    .select()
    .from(workoutSessions)
    .where(eq(workoutSessions.status, 'in_progress'))
    .orderBy(desc(workoutSessions.startedAt))
    .limit(1)
  return rows[0] ?? null
}

/** Planned sets of an exercise today: one less for the legs when they are tired. */
export const plannedSets = (sets: number, muscleGroup: string, legsFeel: LegsFeel | null): number =>
  legsFeel === 'tired' && LEG_MUSCLE_GROUPS.includes(muscleGroup) ? Math.max(1, sets - 1) : sets

/** Creates the log and its planned sets for an exercise done in `slot`. */
const insertExerciseLog = async (input: {
  sessionId: number
  slot: ExerciseSlot
  exercise: Exercise
  sortOrder: number
  legsFeel: LegsFeel | null
  history: ExerciseHistory
}): Promise<void> => {
  const { slot, exercise } = input
  const progression = progressionFor(input.history, slot, exercise)
  const [log] = await getDb()
    .insert(exerciseLogs)
    .values({
      sessionId: input.sessionId,
      exerciseSlotId: slot.id,
      exerciseId: exercise.id,
      sortOrder: input.sortOrder,
      status: 'pending',
      suggestedWeight: progression.suggestedWeight,
      suggestedStatus: progression.status,
    })
    .returning()
  await insertPlannedSets(log.id, input, progression)
}

const insertPlannedSets = async (
  exerciseLogId: number,
  input: {
    slot: ExerciseSlot
    exercise: Exercise
    legsFeel: LegsFeel | null
    history: ExerciseHistory
  },
  progression: ProgressionResult,
) => {
  const [last] = toProgressionHistory(input.history.get(input.exercise.id) ?? [])
  const count = plannedSets(input.slot.sets, input.exercise.muscleGroup, input.legsFeel)
  await getDb()
    .insert(setLogs)
    .values(
      Array.from({ length: count }, (_, setIndex) => ({
        exerciseLogId,
        setIndex,
        ...prefillSetValues(setIndex, last, progression, input.slot.rirMin),
        status: 'pending' as const,
      })),
    )
}

export const startWorkoutSession = async (
  code: WorkoutTemplateCode,
  input: { bodyWeightKg: number | null; legsFeel: LegsFeel | null },
): Promise<number> => {
  const existing = await getInProgressSession()
  if (existing) return existing.id

  const { bodyWeightKg, legsFeel } = input
  if (
    bodyWeightKg !== null &&
    (!Number.isFinite(bodyWeightKg) || bodyWeightKg <= 0 || bodyWeightKg > 300)
  ) {
    throw new Error('INVALID_BODY_WEIGHT')
  }
  const template = (await getAllTemplates()).find((t) => t.code === code)
  if (!template) throw new Error('Template not found')
  if ((await getCompletedToday())[code]) throw new Error('WORKOUT_ALREADY_COMPLETED_TODAY')

  const slots = template.slots.filter((s) => !s.optional)
  const history = await loadExerciseHistory(slots.map((s) => s.exerciseId))
  const today = todayInAppTz()

  const [session] = await getDb()
    .insert(workoutSessions)
    .values({
      workoutTemplateId: template.id,
      date: today,
      startedAt: nowIso(),
      weekNumber: 1,
      mode: 'normal',
      status: 'in_progress',
      legsFeel,
    })
    .returning()

  for (const [sortOrder, slot] of slots.entries()) {
    await insertExerciseLog({
      sessionId: session.id,
      slot,
      exercise: slot.exercise,
      sortOrder,
      legsFeel,
      history,
    })
  }

  if (bodyWeightKg !== null) {
    await logBodyWeightForSession({ sessionId: session.id, date: today, weightKg: bodyWeightKg })
  }

  return session.id
}

export const loadSessionDetail = async (sessionId: number): Promise<SessionDetail | null> => {
  const db = getDb()
  const [head] = await db
    .select({ session: workoutSessions, code: workoutTemplates.code })
    .from(workoutSessions)
    .innerJoin(workoutTemplates, eq(workoutTemplates.id, workoutSessions.workoutTemplateId))
    .where(eq(workoutSessions.id, sessionId))
    .limit(1)
  if (!head) return null
  const { session, code: templateCode } = head

  const [logs, sets, timer, allExercises, optionalSlots] = await Promise.all([
    db
      .select({ log: exerciseLogs, slot: exerciseSlots, exercise: exercises })
      .from(exerciseLogs)
      .innerJoin(exerciseSlots, eq(exerciseSlots.id, exerciseLogs.exerciseSlotId))
      .innerJoin(exercises, eq(exercises.id, exerciseLogs.exerciseId))
      .where(eq(exerciseLogs.sessionId, sessionId))
      .orderBy(asc(exerciseLogs.sortOrder), asc(exerciseLogs.id)),
    db
      .select({ set: setLogs })
      .from(setLogs)
      .innerJoin(exerciseLogs, eq(exerciseLogs.id, setLogs.exerciseLogId))
      .where(eq(exerciseLogs.sessionId, sessionId))
      .orderBy(asc(setLogs.setIndex)),
    db.select().from(restTimers).where(eq(restTimers.sessionId, sessionId)).limit(1),
    db.select().from(exercises).orderBy(asc(exercises.id)),
    db
      .select({ slot: exerciseSlots, exercise: exercises })
      .from(exerciseSlots)
      .innerJoin(exercises, eq(exercises.id, exerciseSlots.exerciseId))
      .where(
        and(
          eq(exerciseSlots.workoutTemplateId, session.workoutTemplateId),
          eq(exerciseSlots.optional, true),
          eq(exerciseSlots.archived, false),
        ),
      )
      .orderBy(asc(exerciseSlots.sortOrder)),
  ])

  const usedIds = new Set(logs.map((l) => l.exercise.id))
  const optionsFor = (exercise: Exercise): Exercise[] =>
    exercise.swapGroup
      ? allExercises.filter((e) => e.swapGroup === exercise.swapGroup && !usedIds.has(e.id))
      : []
  const history = await loadExerciseHistory(
    logs.flatMap((l) => [l.exercise.id, ...optionsFor(l.exercise).map((e) => e.id)]),
  )

  const setsByLog = new Map<number, SetLogRow[]>()
  for (const { set } of sets) {
    const row: SetLogRow = {
      id: set.id,
      setIndex: set.setIndex,
      weight: set.weight,
      reps: set.reps,
      rir: set.rir,
      status: set.status,
      isExtra: set.isExtra,
    }
    const list = setsByLog.get(set.exerciseLogId)
    if (list) list.push(row)
    else setsByLog.set(set.exerciseLogId, [row])
  }

  return {
    session,
    templateCode,
    exercises: logs.map(({ log, slot, exercise }) => {
      const params = paramsFor(slot, exercise)
      const progression = progressionFor(history, slot, exercise)
      return {
        id: log.id,
        slotId: slot.id,
        exerciseId: exercise.id,
        status: log.status,
        suggestedWeight: log.suggestedWeight,
        suggestedStatus: (log.suggestedStatus ?? 'first') as ProgressionStatus,
        hint: progression.hint,
        name: exercise.name,
        cue: exercise.cue,
        muscleGroup: exercise.muscleGroup,
        weightType: exercise.weightType,
        measure: exercise.measure,
        perSide: exercise.perSide,
        repMin: params.repMin,
        repMax: params.repMax,
        rirMin: slot.rirMin,
        rirMax: slot.rirMax,
        increment: params.increment,
        restSec: slot.restSec,
        techniqueClean: log.techniqueClean,
        backFeel: log.backFeel,
        lastResult: lastResultOf(history, exercise),
        sets: setsByLog.get(log.id) ?? [],
        swapOptions: optionsFor(exercise).map((e) => ({
          exerciseId: e.id,
          name: e.name,
          lastResult: lastResultOf(history, e),
        })),
      }
    }),
    optional: optionalSlots
      .filter(({ exercise }) => !usedIds.has(exercise.id))
      .map(({ slot, exercise }) => ({ slotId: slot.id, name: exercise.name, sets: slot.sets })),
    restTimer: timer[0] ? { endsAt: timer[0].endsAt } : null,
  }
}

const getLog = async (exerciseLogId: number) => {
  const [log] = await getDb()
    .select()
    .from(exerciseLogs)
    .where(eq(exerciseLogs.id, exerciseLogId))
    .limit(1)
  if (!log) throw new Error('Exercise log not found')
  return log
}

/** Brings the exercise status in line with its sets. */
const syncLogStatus = async (exerciseLogId: number, skipReason: SkipReason | null = null) => {
  const db = getDb()
  const sets = await db.select().from(setLogs).where(eq(setLogs.exerciseLogId, exerciseLogId))
  const anyDone = sets.some((s) => s.status === 'done')
  const anyPending = sets.some((s) => s.status === 'pending')
  const status = anyPending ? (anyDone ? 'partial' : 'pending') : anyDone ? 'done' : 'skipped'
  await db
    .update(exerciseLogs)
    .set({ status, skipReason: status === 'skipped' ? skipReason : null })
    .where(eq(exerciseLogs.id, exerciseLogId))
}

export const completeSet = async (input: {
  setId: number
  weight: number | null
  reps: number
  rir: number
}) => {
  const db = getDb()
  const [row] = await db
    .select({ set: setLogs, log: exerciseLogs, restSec: exerciseSlots.restSec })
    .from(setLogs)
    .innerJoin(exerciseLogs, eq(exerciseLogs.id, setLogs.exerciseLogId))
    .innerJoin(exerciseSlots, eq(exerciseSlots.id, exerciseLogs.exerciseSlotId))
    .where(eq(setLogs.id, input.setId))
    .limit(1)
  if (!row) throw new Error('Set not found')

  await db
    .update(setLogs)
    .set({
      weight: input.weight,
      reps: input.reps,
      rir: input.rir,
      status: 'done',
      skipReason: null,
      completedAt: row.set.completedAt ?? nowIso(),
    })
    .where(eq(setLogs.id, input.setId))

  // Later sets of the exercise follow the weight actually used.
  if (row.set.status === 'pending' && input.weight !== row.set.weight) {
    await db
      .update(setLogs)
      .set({ weight: input.weight })
      .where(and(eq(setLogs.exerciseLogId, row.log.id), eq(setLogs.status, 'pending')))
  }
  await syncLogStatus(row.log.id)

  // Correcting a finished set, or finishing the very last one, needs no rest.
  const { sessionId } = row.log
  if (row.set.status === 'pending') {
    await db.delete(restTimers).where(eq(restTimers.sessionId, sessionId))
    if ((await countUnresolvedSets(sessionId)) > 0) {
      const endsAt = new Date(Date.now() + row.restSec * 1000).toISOString()
      await db.insert(restTimers).values({ sessionId, endsAt, label: null })
    }
  }
  return sessionId
}

export const skipSet = async (setId: number, reason: SkipReason) => {
  const [set] = await getDb()
    .update(setLogs)
    .set({ status: 'skipped', skipReason: reason, completedAt: nowIso() })
    .where(eq(setLogs.id, setId))
    .returning()
  await syncLogStatus(set.exerciseLogId, reason)
}

/** Skips what is left of the exercise; sets already done stay done. */
export const skipExercise = async (exerciseLogId: number, reason: SkipReason) => {
  await getDb()
    .update(setLogs)
    .set({ status: 'skipped', skipReason: reason, completedAt: nowIso() })
    .where(and(eq(setLogs.exerciseLogId, exerciseLogId), eq(setLogs.status, 'pending')))
  await syncLogStatus(exerciseLogId, reason)
}

export const rateExercise = async (
  exerciseLogId: number,
  rating: { techniqueClean: boolean; backFeel: BackFeel },
) => {
  await getDb().update(exerciseLogs).set(rating).where(eq(exerciseLogs.id, exerciseLogId))
}

export const addExtraSet = async (exerciseLogId: number) => {
  const db = getDb()
  const [last] = await db
    .select()
    .from(setLogs)
    .where(eq(setLogs.exerciseLogId, exerciseLogId))
    .orderBy(desc(setLogs.setIndex))
    .limit(1)

  await db.insert(setLogs).values({
    exerciseLogId,
    setIndex: (last?.setIndex ?? -1) + 1,
    weight: last?.weight ?? null,
    reps: last?.reps ?? null,
    rir: last?.rir ?? null,
    status: 'pending',
    isExtra: true,
  })
  await syncLogStatus(exerciseLogId)
}

/**
 * Replaces an exercise that hasn't been started with another one of its swap
 * group, for this session or (`permanent`) in the program too.
 */
export const swapExercise = async (input: {
  exerciseLogId: number
  exerciseId: number
  permanent: boolean
}) => {
  const db = getDb()
  const log = await getLog(input.exerciseLogId)
  if (log.status !== 'pending') throw new Error('EXERCISE_ALREADY_STARTED')

  const next = await getExerciseById(input.exerciseId)
  const current = log.exerciseId != null ? await getExerciseById(log.exerciseId) : null
  if (!next || !next.swapGroup || next.swapGroup !== current?.swapGroup) {
    throw new Error('INVALID_SWAP')
  }
  if (input.permanent) await replaceSlotExercise(log.exerciseSlotId, next.id)

  const [slot] = await db
    .select()
    .from(exerciseSlots)
    .where(eq(exerciseSlots.id, log.exerciseSlotId))
    .limit(1)
  const [session] = await db
    .select()
    .from(workoutSessions)
    .where(eq(workoutSessions.id, log.sessionId))
    .limit(1)
  const history = await loadExerciseHistory([next.id])
  const progression = progressionFor(history, slot, next)

  await db.delete(setLogs).where(eq(setLogs.exerciseLogId, log.id))
  await db
    .update(exerciseLogs)
    .set({
      exerciseId: next.id,
      suggestedWeight: progression.suggestedWeight,
      suggestedStatus: progression.status,
    })
    .where(eq(exerciseLogs.id, log.id))
  await insertPlannedSets(
    log.id,
    { slot, exercise: next, legsFeel: session.legsFeel, history },
    progression,
  )
}

/** Adds one of the workout's optional exercises to the end of the session. */
export const addOptionalExercise = async (sessionId: number, slotId: number) => {
  const detail = await loadSessionDetail(sessionId)
  if (!detail || !detail.optional.some((o) => o.slotId === slotId)) {
    throw new Error('INVALID_OPTIONAL_EXERCISE')
  }
  const [row] = await getDb()
    .select({ slot: exerciseSlots, exercise: exercises })
    .from(exerciseSlots)
    .innerJoin(exercises, eq(exercises.id, exerciseSlots.exerciseId))
    .where(eq(exerciseSlots.id, slotId))
    .limit(1)
  await insertExerciseLog({
    sessionId,
    slot: row.slot,
    exercise: row.exercise,
    sortOrder: detail.exercises.length,
    legsFeel: detail.session.legsFeel,
    history: await loadExerciseHistory([row.exercise.id]),
  })
}

export const clearRestTimer = async (sessionId: number) => {
  await getDb().delete(restTimers).where(eq(restTimers.sessionId, sessionId))
}

export const adjustRestTimer = async (sessionId: number, deltaSec: number) => {
  const db = getDb()
  const row = await db.select().from(restTimers).where(eq(restTimers.sessionId, sessionId)).limit(1)
  if (!row[0]) return
  const endsAt = new Date(new Date(row[0].endsAt).getTime() + deltaSec * 1000).toISOString()
  await db.update(restTimers).set({ endsAt }).where(eq(restTimers.sessionId, sessionId))
}

export const countUnresolvedSets = async (sessionId: number): Promise<number> => {
  const pending = await getDb()
    .select({ id: setLogs.id })
    .from(setLogs)
    .innerJoin(exerciseLogs, eq(exerciseLogs.id, setLogs.exerciseLogId))
    .where(and(eq(exerciseLogs.sessionId, sessionId), eq(setLogs.status, 'pending')))
  return pending.length
}

export const finishWorkoutSession = async (sessionId: number) => {
  const pending = await countUnresolvedSets(sessionId)
  if (pending > 0) return { ok: false as const, pending }

  await getDb()
    .update(workoutSessions)
    .set({ status: 'completed', finishedAt: nowIso() })
    .where(eq(workoutSessions.id, sessionId))
  await clearRestTimer(sessionId)
  return { ok: true as const, sessionId }
}

/** Finishes with whatever is done; the rest is marked as skipped for lack of time. */
export const finishWorkoutEarly = async (sessionId: number) => {
  const logs = await getDb()
    .select({ id: exerciseLogs.id })
    .from(exerciseLogs)
    .where(
      and(
        eq(exerciseLogs.sessionId, sessionId),
        inArray(exerciseLogs.status, ['pending', 'partial']),
      ),
    )
  for (const { id } of logs) await skipExercise(id, 'no_time')
  return finishWorkoutSession(sessionId)
}

export const SESSION_NOTE_MAX_LENGTH = 2000

export const saveSessionNote = async (sessionId: number, note: string) => {
  const trimmed = note.trim().slice(0, SESSION_NOTE_MAX_LENGTH)
  await getDb()
    .update(workoutSessions)
    .set({ note: trimmed || null })
    .where(eq(workoutSessions.id, sessionId))
}

export const abandonSession = async (sessionId: number) => {
  await getDb()
    .update(workoutSessions)
    .set({ status: 'abandoned', finishedAt: nowIso() })
    .where(eq(workoutSessions.id, sessionId))
  await clearRestTimer(sessionId)
}

export const getCompletedSessions = async (limit = 60) =>
  getDb()
    .select({
      id: workoutSessions.id,
      date: workoutSessions.date,
      code: workoutTemplates.code,
      note: workoutSessions.note,
      doneSets: sql<number>`(
        select count(*) from ${setLogs} s join ${exerciseLogs} l on l.id = s.exercise_log_id
        where l.session_id = ${workoutSessions.id} and s.status = 'done'
      )`,
    })
    .from(workoutSessions)
    .innerJoin(workoutTemplates, eq(workoutTemplates.id, workoutSessions.workoutTemplateId))
    .where(eq(workoutSessions.status, 'completed'))
    .orderBy(desc(workoutSessions.finishedAt))
    .limit(limit)

export interface WorkoutPreview {
  code: WorkoutTemplateCode
  minutes: number
  exercises: {
    slotId: number
    name: string
    muscleGroup: string
    sets: number
    status: ProgressionStatus
    suggestedWeight: number | null
    weightType: WeightType
  }[]
}

const WARM_UP_SEC = 5 * 60

/** Rough length: warm-up, then about 45 s of work per set (80 s for two sides) and the rest. */
const estimateMinutes = (slots: { sets: number; restSec: number; perSide: boolean }[]): number => {
  const sec = slots.reduce((n, s) => n + s.sets * ((s.perSide ? 80 : 45) + s.restSec), WARM_UP_SEC)
  return Math.round(sec / 60 / 5) * 5
}

/** What each workout would look like if started now. */
export const getWorkoutPreviews = async (): Promise<WorkoutPreview[]> => {
  const templates = await getAllTemplates()
  const planned = templates.map((t) => ({ ...t, slots: t.slots.filter((s) => !s.optional) }))
  const history = await loadExerciseHistory(planned.flatMap((t) => t.slots.map((s) => s.exerciseId)))
  return planned.map((t) => ({
    code: t.code,
    minutes: estimateMinutes(t.slots.map((s) => ({ ...s, perSide: s.exercise.perSide }))),
    exercises: t.slots.map((slot) => {
      const progression = progressionFor(history, slot, slot.exercise)
      return {
        slotId: slot.id,
        name: slot.exercise.name,
        muscleGroup: slot.exercise.muscleGroup,
        sets: slot.sets,
        status: progression.status,
        suggestedWeight: progression.suggestedWeight,
        weightType: slot.exercise.weightType,
      }
    }),
  }))
}

export interface ExerciseProgressPoint {
  sessionId: number
  date: string
  /** Strength estimate for weighted exercises, total reps or seconds for the rest. */
  value: number
  result: string
  techniqueClean: boolean | null
  backFeel: BackFeel | null
}

export interface ExerciseProgress {
  exercise: Exercise
  /** Oldest first. */
  points: ExerciseProgressPoint[]
}

const isWeighted = (e: Exercise): boolean => hasLoad(e.weightType) && e.weightType !== 'band'

/** Progress of every exercise that has been done at least once. */
export const getAllExerciseProgress = async (): Promise<ExerciseProgress[]> => {
  const all = await getDb().select().from(exercises).orderBy(asc(exercises.id))
  const history = await loadExerciseHistory(all.map((e) => e.id))
  return all.flatMap((exercise) => {
    const entries = performedEntries(history.get(exercise.id) ?? [])
    if (entries.length === 0) return []
    const points = entries.map((entry) => {
      const sets = doneSets(entry)
      const value = isWeighted(exercise)
        ? Math.max(...sets.map((s) => estimateE1rm(s.weight ?? 0, s.reps ?? 0)))
        : totalReps(sets.map((s) => s.reps ?? 0))
      return {
        sessionId: entry.sessionId,
        date: entry.date,
        value: Math.round(value * 10) / 10,
        result: formatSets(sets, exercise.weightType, exercise.measure),
        techniqueClean: entry.techniqueClean,
        backFeel: entry.backFeel,
      }
    })
    return [{ exercise, points: points.reverse() }]
  })
}

export const isSessionStale = (session: WorkoutSession): boolean =>
  Date.now() - new Date(session.startedAt).getTime() > 12 * 3_600_000
