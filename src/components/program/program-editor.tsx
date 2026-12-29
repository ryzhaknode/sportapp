'use client'

import { useState, useTransition } from 'react'
import { ChevronRight } from 'lucide-react'
import { replaceSlotExerciseAction, updateSlotAction } from '@/app/actions/program'
import { TechniqueFigure } from '@/components/technique/technique-figure'
import { TechniqueGuide } from '@/components/technique/technique-guide'
import { Button } from '@/components/ui/button'
import { Sheet } from '@/components/ui/sheet'
import { ACTION_ERROR_MESSAGE } from '@/lib/action-error'
import type { SlotPatch, SlotWithExercise, TemplateWithSlots } from '@/lib/db/program'
import type { Exercise } from '@/lib/db/schema'
import { WORKOUT_INFO } from '@/lib/program/types'
import { formatRepRange } from '@/lib/progression/weight'
import { getTechnique } from '@/lib/technique/guides'
import { formatDuration, pluralUk } from '@/lib/utils'

interface ProgramEditorProps {
  templates: TemplateWithSlots[]
  swapGroups: Record<string, Exercise[]>
}

const SlotList = ({
  slots,
  onOpen,
}: {
  slots: SlotWithExercise[]
  onOpen: (slot: SlotWithExercise) => void
}) => (
  <ul className="flex flex-col divide-y divide-border/70 rounded-2xl bg-card">
    {slots.map((slot) => (
      <li key={slot.id}>
        <button
          type="button"
          onClick={() => onOpen(slot)}
          className="flex min-h-16 w-full items-center gap-3 px-4 py-2.5 text-left"
        >
          <span className="min-w-0 flex-1">
            <span className="block leading-snug">{slot.exercise.name}</span>
            <span className="text-sm text-muted-foreground">
              {slot.sets} × {formatRepRange(slot.repMin, slot.repMax, slot.exercise.measure, slot.exercise.perSide)}
            </span>
          </span>
          <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden="true" />
        </button>
      </li>
    ))}
  </ul>
)

const Stepper = ({
  label,
  value,
  display,
  step,
  min,
  max,
  onChange,
}: {
  label: string
  value: number
  display?: string
  step: number
  min: number
  max: number
  onChange: (n: number) => void
}) => {
  const buttonClass =
    'flex h-12 w-12 items-center justify-center rounded-xl bg-secondary text-xl disabled:opacity-40'
  const set = (n: number) => onChange(Math.min(max, Math.max(min, Math.round(n * 100) / 100)))
  return (
    <div className="flex items-center gap-2" role="group" aria-label={label}>
      <span className="flex-1 text-[15px]">{label}</span>
      <button type="button" className={buttonClass} aria-label="Менше" disabled={value <= min} onClick={() => set(value - step)}>
        −
      </button>
      <output className="w-14 text-center font-semibold tabular-nums">
        {display ?? String(value).replace('.', ',')}
      </output>
      <button type="button" className={buttonClass} aria-label="Більше" disabled={value >= max} onClick={() => set(value + step)}>
        +
      </button>
    </div>
  )
}

const SlotSheet = ({
  slot,
  alternatives,
  onClose,
}: {
  slot: SlotWithExercise
  alternatives: Exercise[]
  onClose: () => void
}) => {
  const [draft, setDraft] = useState<SlotPatch>({
    sets: slot.sets,
    repMin: slot.repMin,
    repMax: slot.repMax,
    restSec: slot.restSec,
    increment: slot.increment,
    optional: slot.optional,
  })
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  const [showTechnique, setShowTechnique] = useState(false)

  const { measure, weightType } = slot.exercise
  const technique = getTechnique(slot.exercise.name)
  const seconds = measure === 'seconds'
  const repStep = seconds ? 5 : 1
  const patch = (p: Partial<SlotPatch>) => setDraft((d) => ({ ...d, ...p }))

  const run = (action: () => Promise<void>) => {
    setError(null)
    startTransition(async () => {
      try {
        await action()
        onClose()
      } catch {
        setError(ACTION_ERROR_MESSAGE)
      }
    })
  }

  if (showTechnique && technique) {
    return (
      <Sheet title={slot.exercise.name} onClose={onClose}>
        <TechniqueGuide guide={technique} />
        <Button variant="secondary" className="h-12" onClick={() => setShowTechnique(false)}>
          До налаштувань вправи
        </Button>
      </Sheet>
    )
  }

  return (
    <Sheet title={slot.exercise.name} onClose={onClose}>
      {technique && (
        <button
          type="button"
          onClick={() => setShowTechnique(true)}
          className="flex items-center gap-3 rounded-xl bg-secondary p-2 pr-3 text-left"
        >
          <TechniqueFigure drawing={technique.drawing} step="load" className="h-12 w-20 shrink-0" />
          <span className="flex-1 font-medium">Як робити</span>
          <ChevronRight className="h-5 w-5 text-muted-foreground" aria-hidden="true" />
        </button>
      )}
      <Stepper label="Підходи" value={draft.sets} step={1} min={1} max={8} onChange={(sets) => patch({ sets })} />
      <Stepper
        label={seconds ? 'Секунд від' : 'Повторів від'}
        value={draft.repMin}
        step={repStep}
        min={repStep}
        max={draft.repMax}
        onChange={(repMin) => patch({ repMin })}
      />
      <Stepper
        label={seconds ? 'Секунд до' : 'Повторів до'}
        value={draft.repMax}
        step={repStep}
        min={draft.repMin}
        max={seconds ? 180 : 50}
        onChange={(repMax) => patch({ repMax })}
      />
      <Stepper
        label="Відпочинок"
        value={draft.restSec}
        display={formatDuration(draft.restSec)}
        step={15}
        min={15}
        max={300}
        onChange={(restSec) => patch({ restSec })}
      />
      {weightType !== 'bodyweight' && weightType !== 'band' && (
        <Stepper
          label="Крок ваги, кг"
          value={draft.increment}
          step={0.5}
          min={0.5}
          max={20}
          onChange={(increment) => patch({ increment })}
        />
      )}
      <label className="flex min-h-12 items-center justify-between gap-3 text-[15px]">
        Лише за бажанням
        <input
          type="checkbox"
          checked={draft.optional}
          onChange={(e) => patch({ optional: e.target.checked })}
          className="h-6 w-6 accent-amber-400"
        />
      </label>

      {error && (
        <p className="text-sm text-orange-300" role="alert">
          {error}
        </p>
      )}
      <Button className="h-14 text-base" disabled={pending} onClick={() => run(() => updateSlotAction(slot.id, draft))}>
        Зберегти
      </Button>

      {alternatives.length > 0 && (
        <section className="mt-2 flex flex-col gap-2">
          <h3 className="text-sm font-semibold">Замінити вправу на</h3>
          {alternatives.map((ex) => (
            <button
              key={ex.id}
              type="button"
              disabled={pending}
              onClick={() => run(() => replaceSlotExerciseAction(slot.id, ex.id))}
              className="min-h-12 rounded-xl bg-secondary px-4 py-2 text-left text-[15px] disabled:opacity-50"
            >
              {ex.name}
            </button>
          ))}
        </section>
      )}
    </Sheet>
  )
}

export const ProgramEditor = ({ templates, swapGroups }: ProgramEditorProps) => {
  const [open, setOpen] = useState<SlotWithExercise | null>(null)
  const template = open && templates.find((t) => t.id === open.workoutTemplateId)
  const usedIds = new Set(template?.slots.map((s) => s.exerciseId))
  const alternatives = (swapGroups[open?.exercise.swapGroup ?? ''] ?? []).filter(
    (e) => !usedIds.has(e.id),
  )

  return (
    <>
      {templates.map((tpl) => {
        const main = tpl.slots.filter((s) => !s.optional)
        const optional = tpl.slots.filter((s) => s.optional)
        const sets = main.reduce((n, s) => n + s.sets, 0)
        return (
          <section key={tpl.id}>
            <div className="mb-2 flex items-baseline justify-between">
              <h2 className="text-lg font-bold">{WORKOUT_INFO[tpl.code].title}</h2>
              <p className="text-sm text-muted-foreground">
                {sets} {pluralUk(sets, 'підхід', 'підходи', 'підходів')}
              </p>
            </div>
            <SlotList slots={main} onOpen={setOpen} />
            {optional.length > 0 && (
              <>
                <h3 className="mb-2 mt-3 text-sm text-muted-foreground">За бажанням</h3>
                <SlotList slots={optional} onOpen={setOpen} />
              </>
            )}
          </section>
        )
      })}
      {open && (
        <SlotSheet key={open.id} slot={open} alternatives={alternatives} onClose={() => setOpen(null)} />
      )}
    </>
  )
}
