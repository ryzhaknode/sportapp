import type { BackFeel } from '@/lib/db/schema'
import type { ProgressionHistoryEntry, ProgressionResult } from '@/lib/progression/evaluate'

export interface HistorySet {
  setIndex: number
  weight: number | null
  reps: number | null
  rir: number | null
  status: string
  isExtra: boolean
}

/** One row of the completed-sessions ⋈ exercise_logs ⋈ set_logs join (newest session first). */
export interface HistoryRow {
  sessionId: number
  date: string
  logId: number
  exerciseId: number
  logStatus: string
  techniqueClean: boolean | null
  backFeel: BackFeel | null
  set: HistorySet | null
}

/** An exercise's log in one completed session, with its sets ordered by setIndex. */
export interface ExerciseHistoryEntry {
  sessionId: number
  date: string
  logStatus: string
  techniqueClean: boolean | null
  backFeel: BackFeel | null
  sets: HistorySet[]
}

/**
 * Completed history per exercise, newest session first. Keyed by the exercise,
 * not by its slot: a replacement keeps its own progress wherever it is done.
 */
export type ExerciseHistory = Map<number, ExerciseHistoryEntry[]>

export const groupHistoryByExercise = (rows: HistoryRow[]): ExerciseHistory => {
  const byExercise: ExerciseHistory = new Map()
  const entryByKey = new Map<string, { logId: number; entry: ExerciseHistoryEntry }>()

  for (const row of rows) {
    const key = `${row.sessionId}:${row.exerciseId}`
    let found = entryByKey.get(key)
    if (!found) {
      found = {
        logId: row.logId,
        entry: {
          sessionId: row.sessionId,
          date: row.date,
          logStatus: row.logStatus,
          techniqueClean: row.techniqueClean,
          backFeel: row.backFeel,
          sets: [],
        },
      }
      entryByKey.set(key, found)
      const list = byExercise.get(row.exerciseId)
      if (list) list.push(found.entry)
      else byExercise.set(row.exerciseId, [found.entry])
    }
    if (row.logId === found.logId && row.set) found.entry.sets.push(row.set)
  }

  for (const { entry } of entryByKey.values()) {
    entry.sets.sort((a, b) => a.setIndex - b.setIndex)
  }
  return byExercise
}

export const doneSets = (entry: ExerciseHistoryEntry): HistorySet[] =>
  entry.sets.filter((s) => s.status === 'done' && s.reps != null)

/** Sessions where at least one set of the exercise was done. */
export const performedEntries = (entries: ExerciseHistoryEntry[]): ExerciseHistoryEntry[] =>
  entries.filter((e) => e.logStatus !== 'skipped' && doneSets(e).length > 0)

export const toProgressionHistory = (
  entries: ExerciseHistoryEntry[],
): ProgressionHistoryEntry[] =>
  performedEntries(entries).flatMap((entry) => {
    const planned = entry.sets.filter((s) => !s.isExtra)
    const done = planned.filter((s) => s.status === 'done' && s.reps != null)
    if (done.length === 0) return []
    return [
      {
        date: entry.date,
        weight: done[0].weight ?? 0,
        sets: done.map((s) => ({ reps: s.reps!, rir: s.rir ?? 0 })),
        targetSets: planned.length,
        techniqueClean: entry.techniqueClean,
        backFeel: entry.backFeel,
      },
    ]
  })

/**
 * Prefill for planned set `setIndex` of a new session. When the weight stays,
 * repeat what was done last time; when it changes, start from the suggestion.
 */
export const prefillSetValues = (
  setIndex: number,
  last: ProgressionHistoryEntry | undefined,
  progression: Pick<ProgressionResult, 'suggestedWeight' | 'suggestedRepTarget' | 'status'>,
  defaultRir: number,
): { weight: number | null; reps: number; rir: number } => {
  const sameLoad = last != null && last.weight === progression.suggestedWeight
  const repeatReps =
    sameLoad && progression.status !== 'return' && progression.status !== 'decrease_weight'
  const lastSet = last?.sets[setIndex] ?? last?.sets[last.sets.length - 1]
  return {
    weight: progression.suggestedWeight,
    reps: repeatReps && lastSet ? lastSet.reps : progression.suggestedRepTarget,
    rir: defaultRir,
  }
}
