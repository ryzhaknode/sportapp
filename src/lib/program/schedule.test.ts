import { describe, expect, it } from 'vitest'
import { countByRecentWeek, getNextWorkoutCode } from '@/lib/program/schedule'
import { SEED_EXERCISES, SEED_WORKOUTS } from '@/lib/program/seed'
import { pluralUk } from '@/lib/utils'

describe('queue', () => {
  it('alternates A and B', () => {
    expect(getNextWorkoutCode(null)).toBe('A')
    expect(getNextWorkoutCode('A')).toBe('B')
    expect(getNextWorkoutCode('B')).toBe('A')
  })
})

describe('countByRecentWeek', () => {
  it('groups by 7-day blocks ending today and ignores older dates', () => {
    const dates = ['2026-12-29', '2026-12-23', '2026-12-22', '2026-12-02', '2026-12-01']
    expect(countByRecentWeek(dates, '2026-12-29')).toEqual([1, 0, 1, 2])
  })
})

describe('seeded program', () => {
  const byKey = new Map(SEED_EXERCISES.map((e) => [e.key, e]))

  it('uses known exercises, each once per workout', () => {
    for (const w of SEED_WORKOUTS) {
      const keys = w.slots.map((s) => s.exerciseKey)
      expect(new Set(keys).size).toBe(keys.length)
      for (const key of keys) expect(byKey.has(key), key).toBe(true)
    }
  })

  it('keeps gym workouts at 13 planned sets', () => {
    for (const code of ['A', 'B']) {
      const slots = SEED_WORKOUTS.find((w) => w.code === code)!.slots
      expect(slots.filter((s) => !s.optional).reduce((n, s) => n + s.sets, 0)).toBe(13)
    }
  })

  it('keeps body weight and band exercises out of the gym, replacements included', () => {
    const home = new Set(['bodyweight', 'band'])
    for (const w of SEED_WORKOUTS) {
      for (const slot of w.slots) {
        const { swapGroup } = byKey.get(slot.exerciseKey)!
        expect(swapGroup.startsWith('home_'), slot.exerciseKey).toBe(w.code === 'H')
      }
    }
    for (const e of SEED_EXERCISES) {
      expect(home.has(e.weightType), e.key).toBe(e.swapGroup.startsWith('home_'))
    }
  })

  it('offers a replacement for every planned gym exercise', () => {
    for (const w of SEED_WORKOUTS.filter((x) => x.code !== 'H')) {
      for (const slot of w.slots.filter((s) => !s.optional)) {
        const ex = byKey.get(slot.exerciseKey)!
        const others = SEED_EXERCISES.filter((e) => e.swapGroup === ex.swapGroup && e !== ex)
        expect(others.length, ex.name).toBeGreaterThan(0)
      }
    }
  })
})

describe('pluralUk', () => {
  it('picks the Ukrainian form', () => {
    const f = (n: number) => pluralUk(n, 'підхід', 'підходи', 'підходів')
    expect([1, 2, 5, 11, 12, 21, 24, 111].map(f)).toEqual([
      'підхід', 'підходи', 'підходів', 'підходів', 'підходів', 'підхід', 'підходи', 'підходів',
    ])
  })
})
