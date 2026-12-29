import { ConsistencyCard } from '@/components/home/consistency-card'
import { HomeWorkoutSection } from '@/components/home/home-workout-section'
import { StaleSessionBanner } from '@/components/home/stale-session-banner'
import { PageMain } from '@/components/layout/page-main'
import {
  getCompletedToday,
  getConsistency,
  getInProgressSession,
  getNextCode,
  getWorkoutPreviews,
  isSessionStale,
  loadSessionDetail,
} from '@/lib/db/workout-sessions'
import { getSettings } from '@/lib/db/settings'
import { formatDisplayDate, todayInAppTz } from '@/lib/utils'

export const dynamic = 'force-dynamic'

export default async function HomePage() {
  // Seeds an empty database before the parallel reads below.
  await getSettings()
  const [nextCode, previews, completedToday, inProgress, consistency] = await Promise.all([
    getNextCode(),
    getWorkoutPreviews(),
    getCompletedToday(),
    getInProgressSession(),
    getConsistency(),
  ])
  const stale = inProgress != null && isSessionStale(inProgress)
  const active = inProgress && !stale ? await loadSessionDetail(inProgress.id) : null

  return (
    <PageMain className="gap-5">
      <header>
        <p className="text-sm text-muted-foreground first-letter:uppercase">
          {formatDisplayDate(todayInAppTz())}
        </p>
        <h1 className="text-[1.75rem] font-bold leading-tight tracking-tight">Тренування</h1>
      </header>

      {inProgress && stale ? (
        <StaleSessionBanner sessionId={inProgress.id} />
      ) : (
        <HomeWorkoutSection
          nextCode={nextCode}
          previews={previews}
          completedToday={completedToday}
          active={
            active && {
              sessionId: active.session.id,
              code: active.templateCode,
              doneSets: active.exercises
                .flatMap((e) => e.sets)
                .filter((s) => s.status !== 'pending').length,
              totalSets: active.exercises.flatMap((e) => e.sets).length,
            }
          }
        />
      )}

      <ConsistencyCard total={consistency.total} weeks={consistency.weeks} />
    </PageMain>
  )
}
