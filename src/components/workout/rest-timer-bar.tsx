'use client'

import { useEffect, useEffectEvent, useState } from 'react'
import { actionAdjustRestTimer, actionClearRestTimer } from '@/app/actions/workout-session'
import { formatDuration } from '@/lib/utils'
import { playTimerEndSound, vibratePattern } from '@/lib/timer-feedback'
import { createRestCountdown } from '@/lib/rest-countdown'

interface RestTimerBarProps {
  sessionId: number
  endsAt: string | null
  nextLabel: string | null
  soundEnabled: boolean
  vibrationEnabled: boolean
}

/** Rest countdown above the main button; it never covers the set being entered. */
export const RestTimerBar = ({
  sessionId,
  endsAt,
  nextLabel,
  soundEnabled,
  vibrationEnabled,
}: RestTimerBarProps) => {
  const [view, setView] = useState<{ endsAt: string; remaining: number; total: number } | null>(
    null,
  )

  const onWarn = useEffectEvent(() => {
    if (vibrationEnabled) vibratePattern([80])
  })

  const onEnd = useEffectEvent(() => {
    if (vibrationEnabled) vibratePattern([200, 100, 200])
    if (soundEnabled) playTimerEndSound()
    if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
      new Notification('Відпочинок завершено', {
        body: nextLabel ?? 'Наступний підхід',
      })
    }
  })

  useEffect(() => {
    if (!endsAt) return

    const countdown = createRestCountdown(new Date(endsAt).getTime(), Date.now(), {
      onWarn: () => onWarn(),
      onEnd: () => onEnd(),
    })

    let id: ReturnType<typeof setInterval> | undefined
    const tick = () => {
      const remaining = countdown.tick(Date.now())
      setView({ endsAt, remaining, total: countdown.total })
      if (remaining === 0) clearInterval(id)
      return remaining
    }

    if (tick() > 0) id = setInterval(tick, 250)
    return () => clearInterval(id)
  }, [endsAt])

  const remaining = view && view.endsAt === endsAt ? view.remaining : 0
  if (!endsAt || !view || remaining <= 0) return null

  // Losing the connection here only leaves the timer as it was.
  const run = (action: Promise<void>) => void action.catch(() => undefined)
  const buttonClass = 'h-11 min-w-12 rounded-lg bg-secondary px-2 text-sm font-medium'

  return (
    <div className="px-4 pt-3" role="group" aria-label="Відпочинок">
      <div className="flex items-center gap-2">
        <p className="mr-auto">
          <span className="block text-xs text-muted-foreground">Відпочинок</span>
          <span className="text-2xl font-bold leading-none tabular-nums">
            {formatDuration(remaining)}
          </span>
        </p>
        <button
          type="button"
          className={buttonClass}
          aria-label="Менше на 15 секунд"
          onClick={() => run(actionAdjustRestTimer(sessionId, -15))}
        >
          −15
        </button>
        <button
          type="button"
          className={buttonClass}
          aria-label="Більше на 15 секунд"
          onClick={() => run(actionAdjustRestTimer(sessionId, 15))}
        >
          +15
        </button>
        <button
          type="button"
          className={buttonClass}
          onClick={() => run(actionClearRestTimer(sessionId))}
        >
          Досить
        </button>
      </div>
      <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-secondary">
        <div
          className="h-full rounded-full bg-amber-400 transition-all duration-300"
          style={{ width: `${Math.min(100, (remaining / view.total) * 100)}%` }}
        />
      </div>
    </div>
  )
}
