'use client'

import Link from 'next/link'
import { useState } from 'react'
import { ChevronRight } from 'lucide-react'
import type { WorkoutTemplateCode } from '@/lib/db/schema'
import type { WorkoutPreview } from '@/lib/db/workout-sessions'
import {
  MUSCLE_LABELS,
  PROGRESSION_LABELS,
  PROGRESSION_TEXT_CLASS,
  WORKOUT_CODE_COLORS,
  WORKOUT_INFO,
} from '@/lib/program/types'
import { formatWeight } from '@/lib/progression/weight'
import { cn } from '@/lib/utils'

interface HomeWorkoutSectionProps {
  nextCode: WorkoutTemplateCode
  previews: WorkoutPreview[]
  completedToday: Partial<Record<WorkoutTemplateCode, number>>
  active: {
    sessionId: number
    code: WorkoutTemplateCode
    doneSets: number
    totalSets: number
  } | null
}

const ctaClass =
  'flex h-14 w-full items-center justify-center gap-1 rounded-xl text-base font-semibold transition-transform active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'

export const HomeWorkoutSection = ({
  nextCode,
  previews,
  completedToday,
  active,
}: HomeWorkoutSectionProps) => {
  const [selected, setSelected] = useState<WorkoutTemplateCode>(nextCode)
  const code = active?.code ?? selected
  const preview = previews.find((p) => p.code === code)
  if (!preview) return null

  const info = WORKOUT_INFO[code]
  const doneSessionId = active ? undefined : completedToday[code]
  const muscles = [
    ...new Set(preview.exercises.map((e) => MUSCLE_LABELS[e.muscleGroup] ?? e.muscleGroup)),
  ]

  return (
    <section className="flex flex-col gap-3">
      {!active && (
        <div className="grid grid-cols-3 gap-1 rounded-2xl bg-card p-1" role="group" aria-label="Вибір тренування">
          {previews.map((p) => (
            <button
              key={p.code}
              type="button"
              aria-pressed={p.code === code}
              onClick={() => setSelected(p.code)}
              className={cn(
                'flex min-h-12 flex-col items-center justify-center rounded-xl text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                p.code === code ? WORKOUT_CODE_COLORS[p.code] : 'text-muted-foreground',
              )}
            >
              {WORKOUT_INFO[p.code].short}
              {completedToday[p.code] != null ? (
                <span className="text-[11px] font-normal">сьогодні ✓</span>
              ) : (
                p.code === nextCode && <span className="text-[11px] font-normal">за чергою</span>
              )}
            </button>
          ))}
        </div>
      )}

      <div className="rounded-2xl bg-card p-4">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="text-xl font-bold tracking-tight">{info.title}</h2>
          <p className="shrink-0 text-sm tabular-nums text-muted-foreground">
            {active
              ? `${active.doneSets} з ${active.totalSets} підходів`
              : `≈ ${preview.minutes} хв`}
          </p>
        </div>
        <p className="mt-0.5 text-sm text-muted-foreground">{muscles.join(' · ')}</p>

        <ul className="mt-3 divide-y divide-border/70">
          {preview.exercises.map((ex) => {
            const load = formatWeight(ex.suggestedWeight, ex.weightType)
            return (
              <li key={ex.slotId} className="flex items-center justify-between gap-3 py-2.5">
                <span className="min-w-0 text-[15px] leading-snug">{ex.name}</span>
                <span className="shrink-0 text-right text-sm leading-tight tabular-nums">
                  {load && <span className="block font-medium">{load}</span>}
                  <span className={cn('text-xs', PROGRESSION_TEXT_CLASS[ex.status])}>
                    {PROGRESSION_LABELS[ex.status]}
                  </span>
                </span>
              </li>
            )
          })}
        </ul>

        <div className="mt-3">
          {active ? (
            <Link href={`/workout/${active.sessionId}`} className={cn(ctaClass, 'bg-primary text-primary-foreground')}>
              Продовжити
              <ChevronRight className="h-5 w-5" aria-hidden="true" />
            </Link>
          ) : doneSessionId != null ? (
            <Link href={`/workout/${doneSessionId}/summary`} className={cn(ctaClass, 'bg-secondary')}>
              Зроблено сьогодні · підсумок
            </Link>
          ) : (
            <Link href={`/workout/weigh-in/${code}`} className={cn(ctaClass, 'bg-primary text-primary-foreground')}>
              Почати
              <ChevronRight className="h-5 w-5" aria-hidden="true" />
            </Link>
          )}
        </div>
      </div>

      {!active && code === 'H' && (
        <p className="px-1 text-sm text-muted-foreground">
          Запасний варіант, коли до залу не дістатися. Черга залишиться: наступне в залі — {nextCode}.
        </p>
      )}
    </section>
  )
}
