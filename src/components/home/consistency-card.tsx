import type { Consistency } from '@/lib/db/workout-sessions'
import { cn, pluralUk } from '@/lib/utils'

const WEEK_LABELS = ['3 тижні тому', '2 тижні тому', 'Минулий', 'Останні 7 днів']

/** Rolling four weeks instead of a streak: a missed week lowers a bar, it resets nothing. */
export const ConsistencyCard = ({ total, weeks }: Consistency) => {
  const max = Math.max(3, ...weeks)
  return (
    <section className="rounded-2xl bg-card p-4" aria-label="Тренування за останні 4 тижні">
      <p className="text-sm text-muted-foreground">
        {total === 0 ? (
          'Тут буде видно твої тренування за останні 4 тижні'
        ) : (
          <>
            <span className="text-2xl font-bold tabular-nums text-foreground">{total}</span>{' '}
            {pluralUk(total, 'тренування', 'тренування', 'тренувань')} за 4 тижні
          </>
        )}
      </p>
      <ol className="mt-4 grid grid-cols-4 gap-2">
        {weeks.map((count, i) => (
          <li key={WEEK_LABELS[i]} className="flex flex-col items-center gap-1.5">
            <div className="flex h-14 w-full flex-col-reverse gap-1" aria-hidden="true">
              {Array.from({ length: max }, (_, n) => (
                <span
                  key={n}
                  className={cn('w-full flex-1 rounded', n < count ? 'bg-amber-400' : 'bg-secondary')}
                />
              ))}
            </div>
            <span className="text-center text-[11px] leading-tight text-muted-foreground">
              {WEEK_LABELS[i]}
              <span className="sr-only">: {count}</span>
            </span>
          </li>
        ))}
      </ol>
    </section>
  )
}
