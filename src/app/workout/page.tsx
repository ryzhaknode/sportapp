import { redirect } from 'next/navigation'
import { getInProgressSession } from '@/lib/db/workout-sessions'

export const dynamic = 'force-dynamic'

export default async function WorkoutIndexPage() {
  const inProgress = await getInProgressSession()
  redirect(inProgress ? `/workout/${inProgress.id}` : '/')
}
