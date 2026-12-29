'use client'

import { unstable_rethrow } from 'next/navigation'
import { useEffect, useState, useTransition } from 'react'
import { ArrowLeftRight, Check, ChevronRight, ListChecks, SkipForward } from 'lucide-react'
import {
  actionAbandonSession,
  actionAddExtraSet,
  actionAddOptionalExercise,
  actionCompleteSet,
  actionFinishWorkout,
  actionFinishWorkoutEarly,
  actionRateExercise,
  actionSkipExercise,
  actionSkipSet,
  actionSwapExercise,
} from '@/app/actions/workout-session'
import { TechniqueFigure } from '@/components/technique/technique-figure'
import { TechniqueGuide } from '@/components/technique/technique-guide'
import { Button } from '@/components/ui/button'
import { Sheet } from '@/components/ui/sheet'
import { BackAdvice, ExerciseRating, type Rating } from '@/components/workout/exercise-rating'
import { RestTimerBar } from '@/components/workout/rest-timer-bar'
import { SetForm, type SetFormValues } from '@/components/workout/set-form'
import { PlanSheet, SkipSheet, SwapSheet } from '@/components/workout/workout-sheets'
import { ACTION_ERROR_MESSAGE } from '@/lib/action-error'
import type { ExerciseLogRow, SessionDetail, SetLogRow } from '@/lib/db/workout-sessions'
import { formatDecimalKg, parseDecimalKg } from '@/lib/decimal-kg-input'
import { useWakeLock } from '@/lib/hooks/use-wake-lock'
import { PROGRESSION_LABELS, PROGRESSION_TEXT_CLASS, WORKOUT_INFO } from '@/lib/program/types'
import { formatRepRange, formatWeight } from '@/lib/progression/weight'
import { getTechnique } from '@/lib/technique/guides'
import { cn, formatDuration, pluralUk } from '@/lib/utils'

interface ActiveWorkoutProps {
  detail: SessionDetail
  timerSound: boolean
  timerVibration: boolean
}

const hasPending = (ex: ExerciseLogRow): boolean => ex.sets.some((s) => s.status === 'pending')

/** Sets are over, something was done, and it hasn't been rated. */
const needsRating = (ex: ExerciseLogRow): boolean =>
  !hasPending(ex) && ex.status === 'done' && (ex.techniqueClean === null || ex.backFeel === null)

const isOpen = (ex: ExerciseLogRow): boolean => hasPending(ex) || needsRating(ex)

const formFor = (ex: ExerciseLogRow, set: SetLogRow): SetFormValues => {
  const lastDone = [...ex.sets].reverse().find((s) => s.status === 'done')
  const weight = set.weight ?? (ex.weightType === 'band' ? 1 : null)
  return {
    weight: weight === null ? '' : formatDecimalKg(weight),
    reps: (set.status === 'pending' ? lastDone?.reps : null) ?? set.reps ?? ex.repMin,
    rir: set.rir ?? ex.rirMin,
  }
}

const setLabel = (ex: ExerciseLogRow, set: SetLogRow): string => {
  if (set.status === 'skipped') return 'пропуск'
  if (set.status === 'pending') return '—'
  const unit = ex.measure === 'seconds' ? ' с' : ''
  if (ex.weightType === 'bodyweight' || ex.weightType === 'band') return `${set.reps}${unit}`
  return `${formatDecimalKg(set.weight ?? 0).replace('.', ',')} × ${set.reps}`
}

export const ActiveWorkout = ({ detail, timerSound, timerVibration }: ActiveWorkoutProps) => {
  useWakeLock(true)

  const { exercises } = detail
  const sessionId = detail.session.id
  const [index, setIndex] = useState(() => Math.max(0, exercises.findIndex(isOpen)))
  // A tapped finished set, opened for correction; otherwise the first pending one is active.
  const [editingId, setEditingId] = useState<number | null>(null)
  const [form, setForm] = useState<{ setId: number; values: SetFormValues } | null>(null)
  const [rating, setRating] = useState<{ logId: number; value: Rating } | null>(null)
  const [sheet, setSheet] = useState<'plan' | 'swap' | 'skip' | 'technique' | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [elapsedSec, setElapsedSec] = useState(0)
  const [pending, startTransition] = useTransition()

  useEffect(() => {
    const start = new Date(detail.session.startedAt).getTime()
    const tick = () => setElapsedSec(Math.max(0, Math.floor((Date.now() - start) / 1000)))
    tick()
    const id = setInterval(tick, 1000)
    return () => clearInterval(id)
  }, [detail.session.startedAt])

  const exercise = exercises[Math.min(index, exercises.length - 1)]
  if (!exercise) return null

  const activeSet =
    exercise.sets.find((s) => s.id === editingId) ??
    exercise.sets.find((s) => s.status === 'pending') ??
    null
  const values =
    activeSet && form?.setId === activeSet.id
      ? form.values
      : activeSet
        ? formFor(exercise, activeSet)
        : null
  const ratingValue: Rating =
    rating?.logId === exercise.id
      ? rating.value
      : { techniqueClean: exercise.techniqueClean, backFeel: exercise.backFeel }
  const rate = !activeSet && needsRating(exercise)

  // The next unfinished exercise after this one, wrapping to those left behind.
  const order = exercises.map((_, i) => (index + 1 + i) % exercises.length)
  const nextIndex = order.find((i) => i !== index && isOpen(exercises[i])) ?? null
  const nextExercise = nextIndex === null ? null : exercises[nextIndex]

  const goTo = (i: number) => {
    setIndex(i)
    setEditingId(null)
    setError(null)
    setSheet(null)
    window.scrollTo({ top: 0 })
  }

  const run = (action: () => Promise<unknown>, onSuccess?: () => void) => {
    setError(null)
    startTransition(async () => {
      try {
        await action()
        onSuccess?.()
      } catch (e) {
        // A redirect (finish, cancel) arrives as an exception too.
        unstable_rethrow(e)
        setError(ACTION_ERROR_MESSAGE)
      }
    })
  }

  const completeSet = () => {
    if (!activeSet || !values) return
    const noLoad = exercise.weightType === 'bodyweight'
    const weight = noLoad ? null : parseDecimalKg(values.weight)
    if (!noLoad && weight === null) {
      setError('Вкажи вагу, з якою робиш цей підхід')
      return
    }
    if (values.reps <= 0) {
      setError('Вкажи, скільки вийшло. Якщо підходу не було, пропусти його')
      return
    }
    run(
      () => actionCompleteSet({ setId: activeSet.id, weight, reps: values.reps, rir: values.rir }),
      () => {
        setEditingId(null)
        setForm(null)
      },
    )
  }

  const saveRating = (value: Rating) => {
    const { techniqueClean, backFeel } = value
    if (techniqueClean === null || backFeel === null) return
    run(
      () => actionRateExercise(exercise.id, { techniqueClean, backFeel }),
      () => {
        if (nextIndex !== null) goTo(nextIndex)
      },
    )
  }

  const mainButton = (): { label: string; onClick: () => void; disabled?: boolean } => {
    if (activeSet) {
      return editingId === activeSet.id && activeSet.status !== 'pending'
        ? { label: 'Зберегти зміни', onClick: completeSet }
        : { label: `Готово · підхід ${activeSet.setIndex + 1}`, onClick: completeSet }
    }
    if (rate) {
      const untouched = ratingValue.techniqueClean === null && ratingValue.backFeel === null
      if (untouched) {
        return {
          label: 'Чисто, поперек спокійний',
          onClick: () => saveRating({ techniqueClean: true, backFeel: 'ok' }),
        }
      }
      return {
        label: 'Зберегти оцінку',
        onClick: () => saveRating(ratingValue),
        disabled: ratingValue.techniqueClean === null || ratingValue.backFeel === null,
      }
    }
    if (nextExercise && nextIndex !== null) {
      return { label: `Далі: ${nextExercise.name}`, onClick: () => goTo(nextIndex) }
    }
    return { label: 'Завершити тренування', onClick: () => run(() => actionFinishWorkout(sessionId)) }
  }
  const main = mainButton()

  const target = formatWeight(exercise.suggestedWeight, exercise.weightType)
  const technique = getTechnique(exercise.name)
  const canSwap = exercise.status === 'pending' && exercise.swapOptions.length > 0

  return (
    <main className="flex flex-col gap-4 px-4 pb-[calc(19rem+env(safe-area-inset-bottom,0px))] pt-3">
      <header className="flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <p className="text-sm text-muted-foreground">
            {WORKOUT_INFO[detail.templateCode].title} ·{' '}
            <span className="tabular-nums">{formatDuration(elapsedSec)}</span>
          </p>
          <button
            type="button"
            onClick={() => setSheet('plan')}
            className="-mr-2 flex min-h-11 items-center gap-2 rounded-xl px-2 text-sm font-medium"
          >
            <ListChecks className="h-5 w-5" aria-hidden="true" />
            План
          </button>
        </div>
        <div
          className="flex gap-1.5"
          role="img"
          aria-label={`Вправа ${index + 1} з ${exercises.length}`}
        >
          {exercises.map((ex, i) => {
            const resolved = ex.sets.filter((s) => s.status !== 'pending').length
            return (
              <span
                key={ex.id}
                className={cn(
                  'h-1.5 flex-1 overflow-hidden rounded-full bg-secondary',
                  i === index && 'ring-1 ring-amber-400/70 ring-offset-2 ring-offset-background',
                )}
              >
                <span
                  className="block h-full rounded-full bg-amber-400 transition-all"
                  style={{ width: `${(resolved / Math.max(1, ex.sets.length)) * 100}%` }}
                />
              </span>
            )
          })}
        </div>
      </header>

      <section>
        <h1 className="text-2xl font-bold leading-tight tracking-tight">
          {technique ? (
            <button type="button" className="text-left" onClick={() => setSheet('technique')}>
              {exercise.name}
            </button>
          ) : (
            exercise.name
          )}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {exercise.sets.length} {pluralUk(exercise.sets.length, 'підхід', 'підходи', 'підходів')} по{' '}
          {formatRepRange(exercise.repMin, exercise.repMax, exercise.measure, exercise.perSide)}
          {exercise.measure === 'reps' && ` · у запасі ${exercise.rirMin}–${exercise.rirMax}`}
        </p>
      </section>

      <section className="rounded-2xl bg-card p-4">
        <p className={cn('text-sm font-semibold', PROGRESSION_TEXT_CLASS[exercise.suggestedStatus])}>
          {PROGRESSION_LABELS[exercise.suggestedStatus]}
          {target && exercise.suggestedStatus !== 'first' && `: ${target}`}
        </p>
        <p className="mt-0.5 text-sm">{exercise.hint}</p>
        {exercise.lastResult && (
          <p className="mt-2 text-sm text-muted-foreground">
            Минулого разу{' '}
            <span className="font-medium tabular-nums text-foreground">{exercise.lastResult}</span>
          </p>
        )}
      </section>

      {technique && (
        <button
          type="button"
          onClick={() => setSheet('technique')}
          className="flex items-center gap-3 rounded-2xl bg-card p-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <TechniqueFigure drawing={technique.drawing} step="load" className="h-16 w-24 shrink-0" />
          <span className="min-w-0 flex-1">
            <span className="block font-semibold">Як робити</span>
            <span className="line-clamp-2 text-sm leading-snug text-muted-foreground">
              {exercise.cue ?? 'Техніка у 3 кроки'}
            </span>
          </span>
          <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden="true" />
        </button>
      )}

      <section className="flex flex-col gap-4 rounded-2xl bg-card p-4">
        <ol className="flex flex-wrap gap-2">
          {exercise.sets.map((set) => {
            const active = set.id === activeSet?.id
            const resolved = set.status !== 'pending'
            return (
              <li key={set.id} className="min-w-[5.5rem] flex-1">
                <button
                  type="button"
                  disabled={!resolved}
                  aria-label={`Підхід ${set.setIndex + 1}: ${setLabel(exercise, set)}${resolved ? ', виправити' : ''}`}
                  onClick={() => {
                    setEditingId(set.id)
                    setForm(null)
                  }}
                  className={cn(
                    'flex h-14 w-full flex-col items-center justify-center rounded-xl bg-secondary text-sm',
                    active && 'ring-2 ring-amber-400',
                    !active && !resolved && 'opacity-60',
                  )}
                >
                  <span className="flex items-center gap-1 text-xs text-muted-foreground">
                    {set.status === 'done' && (
                      <Check className="h-3.5 w-3.5 text-emerald-300" aria-hidden="true" />
                    )}
                    Підхід {set.setIndex + 1}
                  </span>
                  <span className="font-semibold tabular-nums">{setLabel(exercise, set)}</span>
                </button>
              </li>
            )
          })}
        </ol>

        {activeSet && values && (
          <SetForm
            key={activeSet.id}
            values={values}
            onChange={(v) => {
              setError(null)
              setForm({ setId: activeSet.id, values: v })
            }}
            weightType={exercise.weightType}
            measure={exercise.measure}
            perSide={exercise.perSide}
            increment={exercise.increment}
          />
        )}

        {rate && (
          <>
            <h2 className="font-semibold">Як пройшла вправа?</h2>
            <ExerciseRating
              value={ratingValue}
              onChange={(value) => setRating({ logId: exercise.id, value })}
            />
          </>
        )}

        {!activeSet && exercise.status !== 'skipped' && (
          <Button
            variant="ghost"
            className="h-11 text-muted-foreground"
            disabled={pending}
            onClick={() => run(() => actionAddExtraSet(exercise.id))}
          >
            + ще підхід
          </Button>
        )}
      </section>

      <footer className="fixed inset-x-0 bottom-0 z-40 mx-auto max-w-lg rounded-t-2xl bg-card/95 pb-[calc(0.5rem+env(safe-area-inset-bottom,0px))] shadow-[0_-8px_24px_rgba(0,0,0,0.45)] backdrop-blur-md">
        <RestTimerBar
          sessionId={sessionId}
          endsAt={detail.restTimer?.endsAt ?? null}
          nextLabel={hasPending(exercise) ? exercise.name : (nextExercise?.name ?? null)}
          soundEnabled={timerSound}
          vibrationEnabled={timerVibration}
        />
        <div className="flex flex-col gap-1 px-4 pt-3">
          {error && (
            <p className="pb-1 text-sm text-orange-300" role="alert">
              {error}
            </p>
          )}
          {rate && ratingValue.backFeel && ratingValue.backFeel !== 'ok' && (
            <div className="pb-2">
              <BackAdvice backFeel={ratingValue.backFeel} />
            </div>
          )}
          <Button
            className="h-16 w-full text-lg"
            disabled={pending || main.disabled}
            onClick={main.onClick}
          >
            <span className="truncate">{main.label}</span>
          </Button>
          <div className="flex min-h-11 gap-1">
            {canSwap && (
              <Button variant="ghost" className="flex-1" onClick={() => setSheet('swap')}>
                <ArrowLeftRight className="h-4 w-4" aria-hidden="true" />
                Замінити
              </Button>
            )}
            {hasPending(exercise) && editingId === null && (
              <Button variant="ghost" className="flex-1" onClick={() => setSheet('skip')}>
                <SkipForward className="h-4 w-4" aria-hidden="true" />
                Пропустити
              </Button>
            )}
            {editingId !== null && (
              <Button variant="ghost" className="flex-1" onClick={() => setEditingId(null)}>
                Не змінювати
              </Button>
            )}
          </div>
        </div>
      </footer>

      {sheet === 'technique' && technique && (
        <Sheet title={exercise.name} onClose={() => setSheet(null)}>
          <TechniqueGuide guide={technique} />
        </Sheet>
      )}
      {sheet === 'swap' && (
        <SwapSheet
          options={exercise.swapOptions}
          disabled={pending}
          onClose={() => setSheet(null)}
          onSwap={(exerciseId, permanent) =>
            run(
              () => actionSwapExercise({ exerciseLogId: exercise.id, exerciseId, permanent }),
              () => {
                setForm(null)
                setSheet(null)
              },
            )
          }
        />
      )}
      {sheet === 'skip' && (
        <SkipSheet
          canSkipSet={exercise.sets.filter((s) => s.status === 'pending').length > 1}
          disabled={pending}
          onClose={() => setSheet(null)}
          onSkip={(what, reason) =>
            run(
              () =>
                what === 'set' && activeSet
                  ? actionSkipSet(activeSet.id, reason)
                  : actionSkipExercise(exercise.id, reason),
              () => setSheet(null),
            )
          }
        />
      )}
      {sheet === 'plan' && (
        <PlanSheet
          exercises={exercises}
          optional={detail.optional}
          currentIndex={index}
          hasDoneSets={exercises.some((e) => e.sets.some((s) => s.status === 'done'))}
          disabled={pending}
          onClose={() => setSheet(null)}
          onSelect={goTo}
          onAddOptional={(slotId) =>
            run(
              () => actionAddOptionalExercise(sessionId, slotId),
              () => setSheet(null),
            )
          }
          onFinishEarly={() => run(() => actionFinishWorkoutEarly(sessionId))}
          onAbandon={() => run(() => actionAbandonSession(sessionId))}
        />
      )}
    </main>
  )
}
