import { getAllTemplates } from '@/lib/db/program'
import {
  getNextCode,
  loadExerciseHistory,
  progressionFor,
  type SessionDetail,
} from '@/lib/db/workout-sessions'
import { doneSets, performedEntries } from '@/lib/progression/history'
import { formatSets, formatWeight } from '@/lib/progression/weight'
import { type ExerciseComparison, compareExerciseResult } from '@/lib/workout-summary-compare'
import { PROGRESSION_LABELS, WORKOUT_INFO } from '@/lib/program/types'

export interface ExerciseSummaryRow {
  exerciseId: number
  name: string
  today: string | null
  previous: string | null
  comparison: ExerciseComparison
  /** What the next session of this exercise will suggest. */
  next: string | null
}

export interface WorkoutSummaryData {
  title: string
  date: string
  durationMin: number
  setCount: number
  rows: ExerciseSummaryRow[]
  nextTitle: string
  /** True for the latest session, whose "next" advice is still current. */
  isLatest: boolean
}

export const buildWorkoutSummary = async (detail: SessionDetail): Promise<WorkoutSummaryData> => {
  const { session, exercises } = detail
  const [history, templates, nextCode] = await Promise.all([
    loadExerciseHistory(exercises.map((e) => e.exerciseId)),
    getAllTemplates(),
    getNextCode(),
  ])
  const slots = templates.flatMap((t) => t.slots)

  let isLatest = true
  const rows = exercises.map((ex): ExerciseSummaryRow => {
    const entries = performedEntries(history.get(ex.exerciseId) ?? [])
    const index = entries.findIndex((e) => e.sessionId === session.id)
    const done = index >= 0 ? doneSets(entries[index]) : []
    // History is newest first: the entry after this session is the one before it in time.
    const previous = index >= 0 && entries[index + 1] ? doneSets(entries[index + 1]) : []
    if (index > 0) isLatest = false

    const slot = slots.find((s) => s.id === ex.slotId && s.exerciseId === ex.exerciseId)
    const progression = done.length && slot ? progressionFor(history, slot, slot.exercise) : null
    const load = progression ? formatWeight(progression.suggestedWeight, ex.weightType) : ''

    return {
      exerciseId: ex.exerciseId,
      name: ex.name,
      today: done.length ? formatSets(done, ex.weightType, ex.measure) : null,
      previous: previous.length ? formatSets(previous, ex.weightType, ex.measure) : null,
      comparison: compareExerciseResult(done, previous, ex.weightType, ex.measure),
      next: progression
        ? `${PROGRESSION_LABELS[progression.status]}${load ? ` · ${load}` : ''}`
        : null,
    }
  })

  const started = new Date(session.startedAt).getTime()
  const finished = new Date(session.finishedAt ?? session.startedAt).getTime()
  return {
    title: WORKOUT_INFO[detail.templateCode]?.title ?? 'Тренування',
    date: session.date,
    durationMin: Math.max(1, Math.round((finished - started) / 60_000)),
    setCount: exercises.flatMap((e) => e.sets).filter((s) => s.status === 'done').length,
    rows,
    nextTitle: WORKOUT_INFO[nextCode].title,
    isLatest,
  }
}
