import { describe, expect, it } from 'vitest'
import {
  evaluateProgression,
  type ProgressionHistoryEntry,
  type ProgressionParams,
} from '@/lib/progression/evaluate'

const params: ProgressionParams = {
  repMin: 8,
  repMax: 12,
  rirMin: 2,
  startWeight: null,
  increment: 2.5,
  weightType: 'machine',
}
const TODAY = '2026-12-29'

const entry = (
  date: string,
  reps: number[],
  over: Partial<ProgressionHistoryEntry> & { rir?: number } = {},
): ProgressionHistoryEntry => {
  const { rir = 2, ...rest } = over
  return {
    date,
    weight: 60,
    sets: reps.map((r) => ({ reps: r, rir })),
    targetSets: 3,
    techniqueClean: true,
    backFeel: 'ok',
    ...rest,
  }
}
const top = [12, 12, 12]
const run = (history: ProgressionHistoryEntry[], p: Partial<ProgressionParams> = {}) =>
  evaluateProgression({ ...params, ...p }, history, TODAY)

describe('adding weight', () => {
  it('needs two clean sessions in a row at the top of the range', () => {
    expect(run([entry('2026-12-25', top)])).toMatchObject({ status: 'repeat', suggestedWeight: 60 })
    expect(run([entry('2026-12-25', top), entry('2026-12-20', top)])).toMatchObject({
      status: 'increase_weight',
      suggestedWeight: 62.5,
      suggestedRepTarget: 8,
    })
  })

  it('still happens with one workout a week, when an exercise returns every 14 days', () => {
    expect(run([entry('2026-12-15', top), entry('2026-12-01', top)]).status).toBe('increase_weight')
  })

  it.each([
    ['sloppy technique', { techniqueClean: false }],
    ['no rating', { techniqueClean: null }],
    ['no reps in reserve', { rir: 1 }],
    ['a different weight', { weight: 57.5 }],
    ['a sore back', { backFeel: 'mild' as const }],
  ])('is held back by %s in the earlier session', (_, over) => {
    expect(run([entry('2026-12-25', top), entry('2026-12-20', top, over)]).status).toBe('repeat')
  })

  it('is held back by sloppy technique last time', () => {
    const history = [entry('2026-12-25', top, { techniqueClean: false }), entry('2026-12-20', top)]
    expect(run(history).status).toBe('repeat')
  })

  it('stops at the hardest band and never adds weight to bodyweight exercises', () => {
    const at = (weight: number) => [entry('2026-12-25', top, { weight }), entry('2026-12-20', top, { weight })]
    const band = { weightType: 'band' as const, increment: 1 }
    expect(run(at(1), band)).toMatchObject({ status: 'increase_weight', suggestedWeight: 2 })
    expect(run(at(3), band)).toMatchObject({ status: 'repeat', suggestedWeight: 3 })
    expect(run(at(0), { weightType: 'bodyweight', increment: 0 }).status).toBe('repeat')
  })
})

describe('taking weight off', () => {
  it('eases off when the back was felt, more so when it hurt', () => {
    expect(run([entry('2026-12-25', top, { backFeel: 'mild' })])).toMatchObject({
      status: 'decrease_weight',
      suggestedWeight: 55,
    })
    expect(run([entry('2026-12-25', top, { backFeel: 'pain' })])).toMatchObject({
      status: 'decrease_weight',
      suggestedWeight: 47.5,
    })
  })

  it.each([
    ['2026-12-08', 'add_reps', 60], // 21 days
    ['2026-12-07', 'return', 55], // 22 days
    ['2026-11-16', 'return', 50], // 43 days
  ])('after a break since %s → %s at %d kg', (date, status, weight) => {
    expect(run([entry(date, [10, 10, 9])])).toMatchObject({ status, suggestedWeight: weight })
  })

  it('steps back after three sessions without progress', () => {
    const same = ['2026-12-25', '2026-12-20', '2026-12-15'].map((d) => entry(d, [9, 9, 9]))
    expect(run(same.slice(0, 2)).status).toBe('add_reps')
    expect(run(same)).toMatchObject({ status: 'decrease_weight', suggestedWeight: 55 })
  })
})

describe('otherwise', () => {
  it('starts easy, adds reps, repeats an incomplete session', () => {
    expect(run([])).toMatchObject({ status: 'first', suggestedWeight: null })
    expect(run([entry('2026-12-25', [10, 9, 9])])).toMatchObject({
      status: 'add_reps',
      suggestedRepTarget: 11,
    })
    expect(run([entry('2026-12-25', [12, 12])]).status).toBe('repeat')
  })
})
