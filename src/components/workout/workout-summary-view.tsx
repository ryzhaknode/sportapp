'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { actionSaveSessionNote } from '@/app/actions/workout-session'
import { Button } from '@/components/ui/button'
import { cn, formatDisplayDate, pluralUk } from '@/lib/utils'
import type { WorkoutSummaryData } from '@/lib/workout-summary-data'

interface WorkoutSummaryViewProps {
  sessionId: number
  summary: WorkoutSummaryData
  initialNote: string | null
}

export const WorkoutSummaryView = ({ sessionId, summary, initialNote }: WorkoutSummaryViewProps) => {
  const router = useRouter()
  const [note, setNote] = useState(initialNote ?? '')
  const [savedNote, setSavedNote] = useState(initialNote ?? '')
  const [noteError, setNoteError] = useState<string | null>(null)

  const saveNote = async (): Promise<boolean> => {
    if (note === savedNote) return true
    setNoteError(null)
    try {
      await actionSaveSessionNote(sessionId, note)
      setSavedNote(note)
      return true
    } catch {
      setNoteError('Не вдалося зберегти нотатку. Перевір з’єднання і спробуй ще раз.')
      return false
    }
  }

  return (
    <main className="flex flex-col gap-5 px-4 py-5">
      <header>
        <p className="text-sm text-muted-foreground first-letter:uppercase">
          {formatDisplayDate(summary.date)}
        </p>
        <h1 className="text-[1.75rem] font-bold leading-tight tracking-tight">{summary.title}</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {summary.setCount} {pluralUk(summary.setCount, 'підхід', 'підходи', 'підходів')} ·{' '}
          {summary.durationMin} хв
        </p>
      </header>

      <ul className="flex flex-col divide-y divide-border/70 rounded-2xl bg-card px-4">
        {summary.rows.map((row) => (
          <li key={row.exerciseId} className="py-3">
            <div className="flex items-start justify-between gap-3">
              <Link href={`/history/exercise/${row.exerciseId}`} className="font-medium leading-snug">
                {row.name}
              </Link>
              <span
                className={cn(
                  'shrink-0 text-sm',
                  row.comparison.tone === 'good' ? 'font-semibold text-emerald-300' : 'text-muted-foreground',
                )}
              >
                {row.comparison.label}
              </span>
            </div>
            {row.today && <p className="mt-1 text-sm tabular-nums">{row.today}</p>}
            {row.previous && (
              <p className="text-sm tabular-nums text-muted-foreground">До того {row.previous}</p>
            )}
            {summary.isLatest && row.next && (
              <p className="mt-1 text-sm text-amber-300">Наступного разу: {row.next}</p>
            )}
          </li>
        ))}
      </ul>

      <label className="flex flex-col gap-2 text-sm">
        <span className="text-muted-foreground">Нотатка (за бажанням)</span>
        <textarea
          value={note}
          onChange={(e) => setNote(e.target.value)}
          onBlur={() => void saveNote()}
          rows={3}
          maxLength={2000}
          className="rounded-2xl bg-card p-4 text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          placeholder="Самопочуття, техніка, налаштування тренажера"
        />
      </label>
      {noteError && (
        <p className="text-sm text-orange-300" role="alert">
          {noteError}
        </p>
      )}

      {summary.isLatest && (
        <p className="text-sm text-muted-foreground">
          Далі за чергою: {summary.nextTitle}. Приходь, коли зручно.
        </p>
      )}
      <Button
        className="h-14 w-full text-base"
        onClick={async () => {
          if (await saveNote()) router.push('/')
        }}
      >
        На головну
      </Button>
    </main>
  )
}
