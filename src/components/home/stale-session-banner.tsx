'use client'

import { useState, useTransition } from 'react'
import { unstable_rethrow } from 'next/navigation'
import { actionAbandonSession, actionFinishWorkoutEarly } from '@/app/actions/workout-session'
import { Button } from '@/components/ui/button'
import { ACTION_ERROR_MESSAGE } from '@/lib/action-error'

export const StaleSessionBanner = ({ sessionId }: { sessionId: number }) => {
  const [pending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)

  const run = (action: (id: number) => Promise<unknown>) => {
    setError(null)
    startTransition(async () => {
      try {
        await action(sessionId)
      } catch (e) {
        unstable_rethrow(e)
        setError(ACTION_ERROR_MESSAGE)
      }
    })
  }

  return (
    <section className="rounded-2xl bg-card p-4">
      <h2 className="text-lg font-bold">Є незакрите тренування</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Збережи зроблені підходи, або прибери його з історії.
      </p>
      <div className="mt-4 flex flex-col gap-2">
        <Button className="h-14 text-base" disabled={pending} onClick={() => run(actionFinishWorkoutEarly)}>
          Зберегти зроблене
        </Button>
        <Button variant="ghost" className="h-12" disabled={pending} onClick={() => run(actionAbandonSession)}>
          Не враховувати
        </Button>
      </div>
      {error && (
        <p className="mt-2 text-sm text-orange-300" role="alert">
          {error}
        </p>
      )}
    </section>
  )
}
