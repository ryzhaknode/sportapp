import Link from 'next/link'
import { ChevronRight } from 'lucide-react'
import { PageMain } from '@/components/layout/page-main'
import { getAllExerciseProgress, getCompletedSessions } from '@/lib/db/workout-sessions'
import { WORKOUT_CODE_COLORS, WORKOUT_INFO } from '@/lib/program/types'
import { cn, formatShortDate, parseLocalDate, pluralUk } from '@/lib/utils'

export const dynamic = 'force-dynamic'

export default async function HistoryPage() {
  const [sessions, progress] = await Promise.all([getCompletedSessions(), getAllExerciseProgress()])
  // Most recently trained first.
  const exercises = [...progress].sort((a, b) =>
    b.points[b.points.length - 1].date.localeCompare(a.points[a.points.length - 1].date),
  )

  return (
    <PageMain>
      <header>
        <h1 className="text-[1.75rem] font-bold leading-tight tracking-tight">Прогрес</h1>
      </header>

      {sessions.length === 0 ? (
        <section className="rounded-2xl bg-card p-5">
          <h2 className="font-semibold">Ще немає завершених тренувань</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Після першого тут з’являться результати кожної вправи й історія.
          </p>
          <Link
            href="/"
            className="mt-4 flex h-12 items-center justify-center rounded-xl bg-primary font-semibold text-primary-foreground"
          >
            До тренування
          </Link>
        </section>
      ) : (
        <>
          <section>
            <h2 className="mb-2 text-lg font-bold">Вправи</h2>
            <ul className="flex flex-col divide-y divide-border/70 rounded-2xl bg-card">
              {exercises.map(({ exercise, points }) => {
                const last = points[points.length - 1]
                return (
                  <li key={exercise.id}>
                    <Link
                      href={`/history/exercise/${exercise.id}`}
                      className="flex min-h-16 items-center gap-3 px-4 py-2.5"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block leading-snug">{exercise.name}</span>
                        <span className="text-sm tabular-nums text-muted-foreground">
                          {formatShortDate(last.date)} · {last.result}
                        </span>
                      </span>
                      <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden="true" />
                    </Link>
                  </li>
                )
              })}
            </ul>
          </section>

          <section>
            <h2 className="mb-2 text-lg font-bold">Тренування</h2>
            <ul className="flex flex-col divide-y divide-border/70 rounded-2xl bg-card">
              {sessions.map((s) => (
                <li key={s.id}>
                  <Link href={`/workout/${s.id}/summary`} className="flex min-h-16 items-center gap-3 px-4 py-2.5">
                    <span
                      className={cn(
                        'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-sm font-bold',
                        WORKOUT_CODE_COLORS[s.code] ?? 'bg-secondary',
                      )}
                    >
                      {WORKOUT_INFO[s.code]?.short ?? s.code}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block first-letter:uppercase">
                        {parseLocalDate(s.date).toLocaleDateString('uk-UA', {
                          weekday: 'short',
                          day: 'numeric',
                          month: 'long',
                        })}
                      </span>
                      <span className="block truncate text-sm text-muted-foreground">
                        {s.doneSets} {pluralUk(s.doneSets, 'підхід', 'підходи', 'підходів')}
                        {s.note ? ` · ${s.note}` : ''}
                      </span>
                    </span>
                    <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden="true" />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}
    </PageMain>
  )
}
