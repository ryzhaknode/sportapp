import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ExerciseChart } from '@/components/history/exercise-chart'
import { PageMain } from '@/components/layout/page-main'
import { TechniqueGuide } from '@/components/technique/technique-guide'
import { getExerciseById } from '@/lib/db/program'
import { getAllExerciseProgress } from '@/lib/db/workout-sessions'
import { hasLoad } from '@/lib/progression/weight'
import { getTechnique } from '@/lib/technique/guides'
import { formatShortDate } from '@/lib/utils'

export const dynamic = 'force-dynamic'

const BACK_TEXT = { ok: null, mild: 'поперек відчувався', pain: 'поперек болів' } as const

export default async function ExerciseHistoryPage({
  params,
}: PageProps<'/history/exercise/[exerciseId]'>) {
  const exerciseId = Number((await params).exerciseId)
  if (!Number.isInteger(exerciseId)) notFound()
  const exercise = await getExerciseById(exerciseId)
  if (!exercise) notFound()

  const progress = (await getAllExerciseProgress()).find((p) => p.exercise.id === exerciseId)
  const points = progress?.points ?? []
  const technique = getTechnique(exercise.name)
  const weighted = hasLoad(exercise.weightType) && exercise.weightType !== 'band'
  const metric = weighted
    ? 'Оцінка сили, кг'
    : exercise.measure === 'seconds'
      ? 'Секунд за тренування'
      : 'Повторів за тренування'

  return (
    <PageMain className="gap-5">
      <header>
        <Link href="/history" className="inline-flex min-h-11 items-center text-sm text-muted-foreground">
          ‹ Прогрес
        </Link>
        <h1 className="text-2xl font-bold leading-tight tracking-tight">{exercise.name}</h1>
      </header>

      {points.length > 1 && (
        <section className="rounded-2xl bg-card p-4">
          <h2 className="font-semibold">{metric}</h2>
          {weighted && (
            <p className="mt-0.5 text-sm text-muted-foreground">
              Розраховано з ваги й повторів, щоб було видно зростання між підвищеннями ваги.
            </p>
          )}
          <ExerciseChart
            data={points.map((p) => ({ label: formatShortDate(p.date), value: p.value }))}
            name={metric}
          />
        </section>
      )}

      {points.length === 0 ? (
        <p className="rounded-2xl bg-card p-4 text-sm text-muted-foreground">
          Цієї вправи ще не було в завершених тренуваннях.
        </p>
      ) : (
        <ul className="flex flex-col divide-y divide-border/70 rounded-2xl bg-card px-4">
          {[...points].reverse().map((p) => {
            const notes = [
              p.techniqueClean === false ? 'техніка з огріхами' : null,
              p.backFeel ? BACK_TEXT[p.backFeel] : null,
            ].filter(Boolean)
            return (
              <li key={p.sessionId} className="flex items-baseline justify-between gap-4 py-3">
                <span className="shrink-0 text-sm text-muted-foreground">{formatShortDate(p.date)}</span>
                <span className="text-right">
                  <span className="block font-medium tabular-nums">{p.result}</span>
                  {notes.length > 0 && (
                    <span className="text-xs text-orange-300">{notes.join(', ')}</span>
                  )}
                </span>
              </li>
            )
          })}
        </ul>
      )}

      {technique && (
        <section className="rounded-2xl bg-card p-4">
          <h2 className="mb-4 text-lg font-bold">Техніка</h2>
          <TechniqueGuide guide={technique} />
        </section>
      )}
    </PageMain>
  )
}
