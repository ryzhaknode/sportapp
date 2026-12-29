'use client'

import type { BackFeel } from '@/lib/db/schema'
import { cn } from '@/lib/utils'

export interface Rating {
  techniqueClean: boolean | null
  backFeel: BackFeel | null
}

interface ExerciseRatingProps {
  value: Rating
  onChange: (value: Rating) => void
}

const TECHNIQUE = [
  { value: true, label: 'Чиста' },
  { value: false, label: 'Були огріхи' },
]
const BACK: { value: BackFeel; label: string }[] = [
  { value: 'ok', label: 'Спокійний' },
  { value: 'mild', label: 'Відчувався' },
  { value: 'pain', label: 'Болів' },
]

const choiceClass = (active: boolean) =>
  cn(
    'min-h-12 flex-1 rounded-xl px-1 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
    active ? 'bg-amber-400/15 text-amber-200 ring-2 ring-amber-400/60' : 'bg-secondary',
  )

export const ExerciseRating = ({ value, onChange }: ExerciseRatingProps) => (
  <div className="flex flex-col gap-4">
    <fieldset>
      <legend className="mb-1.5 text-sm text-muted-foreground">Техніка</legend>
      <div className="flex gap-2">
        {TECHNIQUE.map((o) => (
          <button
            key={o.label}
            type="button"
            aria-pressed={value.techniqueClean === o.value}
            className={choiceClass(value.techniqueClean === o.value)}
            onClick={() => onChange({ ...value, techniqueClean: o.value })}
          >
            {o.label}
          </button>
        ))}
      </div>
    </fieldset>
    <fieldset>
      <legend className="mb-1.5 text-sm text-muted-foreground">Поперек</legend>
      <div className="flex gap-2">
        {BACK.map((o) => (
          <button
            key={o.value}
            type="button"
            aria-pressed={value.backFeel === o.value}
            className={choiceClass(value.backFeel === o.value)}
            onClick={() => onChange({ ...value, backFeel: o.value })}
          >
            {o.label}
          </button>
        ))}
      </div>
    </fieldset>
  </div>
)

/** Shown right above the save button, where the fixed footer can't hide it. */
export const BackAdvice = ({ backFeel }: { backFeel: BackFeel | null }) => {
  if (backFeel === 'mild') {
    return (
      <p className="text-sm text-muted-foreground">Наступного разу запропоную меншу вагу.</p>
    )
  }
  if (backFeel === 'pain') {
    return (
      <p className="rounded-xl bg-orange-400/10 p-3 text-sm text-orange-200" role="alert">
        Сьогодні цю вправу більше не роби. Якщо біль віддає в ногу, є оніміння чи слабкість або
        він не минає 2–3 дні, звернися до лікаря.
      </p>
    )
  }
  return null
}
