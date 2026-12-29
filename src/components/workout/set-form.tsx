'use client'

import { BAND_LEVELS, type Measure, type WeightType } from '@/lib/program/types'
import { formatDecimalKg, parseDecimalKg, sanitizeDecimalKgInput } from '@/lib/decimal-kg-input'
import { cn } from '@/lib/utils'

export interface SetFormValues {
  /** As typed; empty until a weight is chosen for the first time. */
  weight: string
  reps: number
  rir: number
}

interface SetFormProps {
  values: SetFormValues
  onChange: (values: SetFormValues) => void
  weightType: WeightType
  measure: Measure
  perSide: boolean
  increment: number
}

/** Reps in reserve as three choices; the stored value is the lower bound of each. */
const RIR_OPTIONS = [
  { value: 0, label: '0–1', matches: (rir: number) => rir <= 1 },
  { value: 2, label: '2–3', matches: (rir: number) => rir === 2 || rir === 3 },
  { value: 4, label: '4+', matches: (rir: number) => rir >= 4 },
]

const stepClass =
  'flex h-14 w-12 shrink-0 items-center justify-center rounded-xl bg-secondary text-2xl active:bg-border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'
const choiceClass = (active: boolean) =>
  cn(
    'h-12 flex-1 rounded-xl text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
    active ? 'bg-amber-400/15 text-amber-200 ring-2 ring-amber-400/60' : 'bg-secondary',
  )

export const SetForm = ({
  values,
  onChange,
  weightType,
  measure,
  perSide,
  increment,
}: SetFormProps) => {
  const isBand = weightType === 'band'
  const hasWeight = weightType !== 'bodyweight' && !isBand
  const repStep = measure === 'seconds' ? 5 : 1
  const step = increment || 1
  const weight = parseDecimalKg(values.weight)

  const setWeight = (kg: number) =>
    onChange({ ...values, weight: formatDecimalKg(Math.max(0, kg)) })

  return (
    <div className="flex flex-col gap-4">
      {isBand && (
        <fieldset>
          <legend className="mb-1.5 text-sm text-muted-foreground">Стрічка</legend>
          <div className="flex gap-2">
            {BAND_LEVELS.map(({ level, label }) => (
              <button
                key={level}
                type="button"
                aria-pressed={weight === level}
                className={choiceClass(weight === level)}
                onClick={() => onChange({ ...values, weight: String(level) })}
              >
                {label}
              </button>
            ))}
          </div>
        </fieldset>
      )}

      <div className={cn('grid gap-3', hasWeight && 'grid-cols-2')}>
        {hasWeight && (
          <div>
            <label htmlFor="setWeight" className="mb-1.5 block text-sm text-muted-foreground">
              {weightType === 'dumbbell_per_hand' ? 'Гантель, кг' : 'Вага, кг'}
            </label>
            <div className="flex gap-1">
              <button
                type="button"
                className={stepClass}
                aria-label="Менша вага"
                onClick={() => setWeight((weight ?? 0) - step)}
              >
                −
              </button>
              <input
                id="setWeight"
                type="text"
                inputMode="decimal"
                autoComplete="off"
                enterKeyHint="done"
                placeholder="?"
                value={values.weight}
                onFocus={(e) => e.target.select()}
                onChange={(e) =>
                  onChange({ ...values, weight: sanitizeDecimalKgInput(e.target.value) })
                }
                className="h-14 w-0 min-w-0 flex-1 rounded-xl bg-background text-center text-xl font-bold tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
              <button
                type="button"
                className={stepClass}
                aria-label="Більша вага"
                onClick={() => setWeight((weight ?? 0) + step)}
              >
                +
              </button>
            </div>
          </div>
        )}
        <div>
          <p id="repsLabel" className="mb-1.5 text-sm text-muted-foreground">
            {measure === 'seconds' ? 'Секунди' : 'Повтори'}
            {perSide ? ' на бік' : ''}
          </p>
          <div className="flex gap-1" role="group" aria-labelledby="repsLabel">
            <button
              type="button"
              className={stepClass}
              aria-label="Менше"
              onClick={() => onChange({ ...values, reps: Math.max(0, values.reps - repStep) })}
            >
              −
            </button>
            <output className="flex h-14 min-w-0 flex-1 items-center justify-center rounded-xl bg-background text-xl font-bold tabular-nums">
              {values.reps}
            </output>
            <button
              type="button"
              className={stepClass}
              aria-label="Більше"
              onClick={() => onChange({ ...values, reps: values.reps + repStep })}
            >
              +
            </button>
          </div>
        </div>
      </div>

      <fieldset>
        <legend className="mb-1.5 text-sm text-muted-foreground">
          {measure === 'seconds'
            ? 'Як далося'
            : 'Скільки повторів ще було в запасі'}
        </legend>
        <div className="flex gap-2">
          {RIR_OPTIONS.map(({ value, label, matches }) => (
            <button
              key={value}
              type="button"
              aria-pressed={matches(values.rir)}
              className={choiceClass(matches(values.rir))}
              onClick={() => onChange({ ...values, rir: value })}
            >
              {measure === 'seconds'
                ? { 0: 'На межі', 2: 'Є запас', 4: 'Легко' }[value]
                : label}
            </button>
          ))}
        </div>
      </fieldset>
    </div>
  )
}
