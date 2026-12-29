import { describe, expect, it } from 'vitest'
import {
  groupHistoryByExercise,
  type HistoryRow,
  prefillSetValues,
  toProgressionHistory,
} from '@/lib/progression/history'
import { formatRepRange, formatSets, formatWeight, reduceWeight } from '@/lib/progression/weight'

const row = (over: Partial<HistoryRow>, set: Partial<NonNullable<HistoryRow['set']>> = {}): HistoryRow => ({
  sessionId: 1,
  date: '2026-12-01',
  logId: 1,
  exerciseId: 7,
  logStatus: 'done',
  techniqueClean: true,
  backFeel: 'ok',
  set: { setIndex: 0, weight: 60, reps: 10, rir: 2, status: 'done', isExtra: false, ...set },
  ...over,
})

describe('history', () => {
  it('groups by exercise, keeps session order and sorts sets', () => {
    const history = groupHistoryByExercise([
      row({ sessionId: 2, logId: 5 }, { setIndex: 1, reps: 9 }),
      row({ sessionId: 2, logId: 5 }),
      row({}),
      row({ logId: 2, exerciseId: 8 }),
    ])
    expect(history.get(7)!.map((e) => e.sessionId)).toEqual([2, 1])
    expect(history.get(7)![0].sets.map((s) => s.reps)).toEqual([10, 9])
    expect(history.get(8)).toHaveLength(1)
  })

  it('feeds progression with planned done sets only', () => {
    const history = groupHistoryByExercise([
      row({}),
      row({}, { setIndex: 1, status: 'skipped', reps: null }),
      row({}, { setIndex: 2, isExtra: true, reps: 20 }),
      row({ sessionId: 2, logId: 2, logStatus: 'skipped' }),
    ])
    expect(toProgressionHistory(history.get(7)!)).toEqual([
      expect.objectContaining({ weight: 60, targetSets: 2, sets: [{ reps: 10, rir: 2 }] }),
    ])
  })
})

describe('prefillSetValues', () => {
  const [last] = toProgressionHistory(
    groupHistoryByExercise([row({}), row({}, { setIndex: 1, reps: 8 })]).get(7)!,
  )
  it('repeats last reps at the same weight, restarts at a new one', () => {
    const same = { status: 'add_reps' as const, suggestedWeight: 60, suggestedRepTarget: 11 }
    expect(prefillSetValues(1, last, same, 2)).toEqual({ weight: 60, reps: 8, rir: 2 })
    expect(prefillSetValues(2, last, same, 2).reps).toBe(8)
    const more = { status: 'increase_weight' as const, suggestedWeight: 62.5, suggestedRepTarget: 8 }
    expect(prefillSetValues(0, last, more, 2)).toEqual({ weight: 62.5, reps: 8, rir: 2 })
  })
})

describe('formatting', () => {
  it('formats loads and sets', () => {
    expect(formatWeight(62.5, 'machine')).toBe('62,5 кг')
    expect(formatWeight(2, 'band')).toBe('середня стрічка')
    expect(formatWeight(0, 'bodyweight')).toBe('')
    expect(formatSets([{ weight: 60, reps: 12 }, { weight: 60, reps: 11 }], 'machine', 'reps')).toBe('60 кг × 12, 11')
    expect(formatSets([{ weight: 60, reps: 12 }, { weight: 55, reps: 11 }], 'machine', 'reps')).toBe('60 кг × 12 · 55 кг × 11')
    expect(formatSets([{ weight: null, reps: 40 }, { weight: null, reps: 35 }], 'bodyweight', 'seconds')).toBe('40, 35 с')
    expect(formatRepRange(20, 40, 'seconds', true)).toBe('20–40 с на бік')
  })

  it('reduces in whole steps from the current weight', () => {
    expect(reduceWeight(61, 0.9, 5)).toBe(56)
    expect(reduceWeight(5, 0.9, 1)).toBe(4)
    expect(reduceWeight(1, 0.9, 1, 1)).toBe(1)
  })
})
