'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Sheet } from '@/components/ui/sheet'
import { SKIP_REASON_LABELS, type SkipReason } from '@/lib/db/schema'
import type { ExerciseLogRow, OptionalExercise, SwapOption } from '@/lib/db/workout-sessions'
import { cn } from '@/lib/utils'

const rowClass =
  'flex min-h-14 w-full flex-col items-start justify-center rounded-xl bg-secondary px-4 py-2 text-left disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'

export const SwapSheet = ({
  options,
  disabled,
  onClose,
  onSwap,
}: {
  options: SwapOption[]
  disabled: boolean
  onClose: () => void
  onSwap: (exerciseId: number, permanent: boolean) => void
}) => {
  const [chosen, setChosen] = useState<SwapOption | null>(null)

  if (chosen) {
    return (
      <Sheet title={chosen.name} onClose={onClose}>
        <Button
          className="h-14 text-base"
          disabled={disabled}
          onClick={() => onSwap(chosen.exerciseId, false)}
        >
          Тільки сьогодні
        </Button>
        <Button
          variant="secondary"
          className="h-14 text-base"
          disabled={disabled}
          onClick={() => onSwap(chosen.exerciseId, true)}
        >
          Замінити в плані
        </Button>
        <Button variant="ghost" className="h-12" onClick={() => setChosen(null)}>
          Обрати іншу
        </Button>
      </Sheet>
    )
  }

  return (
    <Sheet title="Чим замінити" onClose={onClose}>
      <ul className="flex flex-col gap-2">
        {options.map((o) => (
          <li key={o.exerciseId}>
            <button type="button" className={rowClass} onClick={() => setChosen(o)}>
              <span className="font-medium">{o.name}</span>
              <span className="text-xs text-muted-foreground">
                {o.lastResult ? `Минулого разу ${o.lastResult}` : 'Ще не було'}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </Sheet>
  )
}

export const SkipSheet = ({
  canSkipSet,
  disabled,
  onClose,
  onSkip,
}: {
  canSkipSet: boolean
  disabled: boolean
  onClose: () => void
  onSkip: (what: 'set' | 'exercise', reason: SkipReason) => void
}) => {
  const [what, setWhat] = useState<'set' | 'exercise'>('exercise')
  return (
    <Sheet title="Пропустити" onClose={onClose}>
      {canSkipSet && (
        <div className="grid grid-cols-2 gap-1 rounded-xl bg-background p-1">
          {(['exercise', 'set'] as const).map((v) => (
            <button
              key={v}
              type="button"
              aria-pressed={what === v}
              onClick={() => setWhat(v)}
              className={cn(
                'min-h-11 rounded-lg text-sm font-medium',
                what === v ? 'bg-secondary' : 'text-muted-foreground',
              )}
            >
              {v === 'set' ? 'Лише підхід' : 'Решту вправи'}
            </button>
          ))}
        </div>
      )}
      {(Object.keys(SKIP_REASON_LABELS) as SkipReason[]).map((key) => (
        <button
          key={key}
          type="button"
          className={rowClass}
          disabled={disabled}
          onClick={() => onSkip(what, key)}
        >
          {SKIP_REASON_LABELS[key]}
        </button>
      ))}
    </Sheet>
  )
}

const statusText = (ex: ExerciseLogRow): string => {
  const done = ex.sets.filter((s) => s.status === 'done').length
  if (ex.status === 'skipped') return 'Пропущено'
  if (ex.status === 'done') return 'Зроблено'
  return `${done} з ${ex.sets.length} підходів`
}

export const PlanSheet = ({
  exercises,
  optional,
  currentIndex,
  hasDoneSets,
  disabled,
  onClose,
  onSelect,
  onAddOptional,
  onFinishEarly,
  onAbandon,
}: {
  exercises: ExerciseLogRow[]
  optional: OptionalExercise[]
  currentIndex: number
  hasDoneSets: boolean
  disabled: boolean
  onClose: () => void
  onSelect: (index: number) => void
  onAddOptional: (slotId: number) => void
  onFinishEarly: () => void
  onAbandon: () => void
}) => {
  const [confirmAbandon, setConfirmAbandon] = useState(false)
  return (
    <Sheet title="Сьогоднішнє тренування" onClose={onClose}>
      <ul className="flex flex-col gap-2">
        {exercises.map((ex, i) => (
          <li key={ex.id}>
            <button
              type="button"
              aria-current={i === currentIndex}
              className={cn(rowClass, i === currentIndex && 'ring-2 ring-amber-400/60')}
              onClick={() => onSelect(i)}
            >
              <span className="font-medium">{ex.name}</span>
              <span className="text-xs text-muted-foreground">{statusText(ex)}</span>
            </button>
          </li>
        ))}
      </ul>

      {optional.length > 0 && (
        <section className="mt-2 flex flex-col gap-2">
          <h3 className="text-sm font-semibold">Додати, якщо є сили</h3>
          {optional.map((o) => (
            <button
              key={o.slotId}
              type="button"
              className="flex min-h-12 w-full items-center justify-between gap-3 rounded-xl border border-dashed border-border px-4 text-left text-sm disabled:opacity-50"
              disabled={disabled}
              onClick={() => onAddOptional(o.slotId)}
            >
              {o.name}
              <span className="shrink-0 text-muted-foreground">+ {o.sets} підх.</span>
            </button>
          ))}
        </section>
      )}

      <div className="mt-2 flex flex-col gap-1">
        {hasDoneSets && (
          <Button variant="secondary" className="h-12" disabled={disabled} onClick={onFinishEarly}>
            Завершити на цьому
          </Button>
        )}
        {confirmAbandon ? (
          <Button variant="destructive" className="h-12" disabled={disabled} onClick={onAbandon}>
            Так, прибрати це тренування
          </Button>
        ) : (
          <Button
            variant="ghost"
            className="h-12 text-muted-foreground"
            onClick={() => setConfirmAbandon(true)}
          >
            Скасувати тренування
          </Button>
        )}
      </div>
    </Sheet>
  )
}
