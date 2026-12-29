'use client'

import Link from 'next/link'
import { unstable_rethrow } from 'next/navigation'
import { useState, useTransition } from 'react'
import { actionStartWorkout } from '@/app/actions/workout-session'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import type { LegsFeel, WorkoutTemplateCode } from '@/lib/db/schema'
import { formatDecimalKg, parseDecimalKg, sanitizeDecimalKgInput } from '@/lib/decimal-kg-input'
import { cn } from '@/lib/utils'

interface StartWorkoutFormProps {
  code: WorkoutTemplateCode
  defaultWeightKg: number | null
}

const LEGS: { value: LegsFeel; label: string }[] = [
  { value: 'fresh', label: 'Нормально' },
  { value: 'tired', label: 'Втомлені' },
]

export const StartWorkoutForm = ({ code, defaultWeightKg }: StartWorkoutFormProps) => {
  const [weight, setWeight] = useState('')
  const [legsFeel, setLegsFeel] = useState<LegsFeel>('fresh')
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    const kg = weight.trim() === '' ? null : parseDecimalKg(weight)
    if (weight.trim() !== '' && (kg == null || kg < 30 || kg > 300)) {
      setError('Вага має бути від 30 до 300 кг, наприклад 74,2')
      return
    }
    setError(null)
    startTransition(async () => {
      try {
        await actionStartWorkout(code, { bodyWeightKg: kg, legsFeel })
      } catch (err) {
        unstable_rethrow(err)
        setError('Не вдалося почати. Перевір інтернет і спробуй ще раз.')
      }
    })
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4">
      <fieldset className="rounded-2xl bg-card p-4">
        <legend className="float-left mb-3 w-full font-semibold">Як ноги сьогодні?</legend>
        <div className="clear-both grid grid-cols-2 gap-2">
          {LEGS.map(({ value, label }) => (
            <button
              key={value}
              type="button"
              aria-pressed={legsFeel === value}
              onClick={() => setLegsFeel(value)}
              className={cn(
                'h-14 rounded-xl font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                legsFeel === value
                  ? 'bg-amber-400/15 text-amber-200 ring-2 ring-amber-400/60'
                  : 'bg-secondary',
              )}
            >
              {label}
            </button>
          ))}
        </div>
        <p className="mt-3 text-sm text-muted-foreground">
          {legsFeel === 'tired'
            ? 'У вправах на ноги буде на один підхід менше.'
            : 'Після тенісу чи важкого дня обери «Втомлені».'}
        </p>
      </fieldset>

      <div className="rounded-2xl bg-card p-4">
        <label htmlFor="bodyWeight" className="font-semibold">
          Вага тіла, кг{' '}
          <span className="font-normal text-muted-foreground">(за бажанням)</span>
        </label>
        <Input
          id="bodyWeight"
          type="text"
          inputMode="decimal"
          autoComplete="off"
          enterKeyHint="done"
          placeholder={
            defaultWeightKg != null
              ? `минулого разу ${formatDecimalKg(defaultWeightKg)}`
              : 'наприклад 74,2'
          }
          value={weight}
          onChange={(e) => setWeight(sanitizeDecimalKgInput(e.target.value))}
          className="mt-3 h-14 text-center text-lg tabular-nums"
        />
      </div>

      {error && (
        <p className="text-sm text-orange-300" role="alert">
          {error}
        </p>
      )}

      <Button type="submit" disabled={pending} className="h-16 w-full text-lg">
        {pending ? 'Запускаю…' : 'Почати тренування'}
      </Button>
      <Link href="/" className="flex min-h-11 items-center justify-center text-sm text-muted-foreground">
        Назад
      </Link>
    </form>
  )
}
