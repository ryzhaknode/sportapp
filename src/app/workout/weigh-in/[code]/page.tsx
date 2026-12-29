import { notFound, redirect } from 'next/navigation'
import { StartWorkoutForm } from '@/components/workout/start-workout-form'
import { getLatestBodyWeight } from '@/lib/db/body-weight'
import { getCompletedToday, getInProgressSession } from '@/lib/db/workout-sessions'
import { isWorkoutCode } from '@/lib/program/schedule'
import { WORKOUT_INFO } from '@/lib/program/types'

export const dynamic = 'force-dynamic'

export default async function StartWorkoutPage({ params }: PageProps<'/workout/weigh-in/[code]'>) {
  const { code } = await params
  if (!isWorkoutCode(code)) notFound()

  const [latest, completedToday, inProgress] = await Promise.all([
    getLatestBodyWeight(),
    getCompletedToday(),
    getInProgressSession(),
  ])
  if (inProgress) redirect(`/workout/${inProgress.id}`)
  if (completedToday[code] != null) redirect('/')

  return (
    <main className="flex flex-col gap-6 px-4 py-6">
      <header>
        <p className="text-sm text-muted-foreground">{WORKOUT_INFO[code].place}</p>
        <h1 className="text-[1.75rem] font-bold leading-tight tracking-tight">
          {WORKOUT_INFO[code].title}
        </h1>
      </header>
      <StartWorkoutForm code={code} defaultWeightKg={latest} />
    </main>
  )
}
