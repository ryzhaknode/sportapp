import { describe, expect, it } from 'vitest'
import { SEED_EXERCISES } from '@/lib/program/seed'
import { DRAWINGS } from '@/lib/technique/drawings'
import { distance, FLOOR_Y, LENGTH } from '@/lib/technique/figure'
import { getTechnique, GUIDE_TEXTS } from '@/lib/technique/guides'

const keys = SEED_EXERCISES.map((e) => e.key).sort()

describe('technique guides', () => {
  it('cover exactly the exercises of the catalogue', () => {
    expect(Object.keys(GUIDE_TEXTS).sort()).toEqual(keys)
    expect(Object.keys(DRAWINGS).sort()).toEqual(keys)
    expect(new Set(SEED_EXERCISES.map((e) => e.name)).size).toBe(SEED_EXERCISES.length)
    expect(getTechnique('Жим ногами')?.mistakes.length).toBeGreaterThan(0)
    expect(getTechnique('Невідома вправа')).toBeNull()
  })

  it.each(keys)('%s: limbs keep their length and stay in the picture', (key) => {
    const drawing = DRAWINGS[key]
    for (const figure of [drawing.start, drawing.load]) {
      for (const bone of figure.bones) {
        for (const [x, y] of [bone.from, bone.to]) {
          expect(x).toBeGreaterThan(5)
          expect(x).toBeLessThan(195)
          expect(y).toBeLessThanOrEqual(FLOOR_Y + 2)
        }
        // Seen from above, or towards the viewer, limbs look shorter; never longer.
        if (drawing.floor && bone.part !== 'torso' && bone.part !== 'foot') {
          expect(distance(bone.from, bone.to), `${key} ${bone.part}`).toBeLessThan(LENGTH[bone.part] + 1.5)
        }
      }
    }
  })
})
