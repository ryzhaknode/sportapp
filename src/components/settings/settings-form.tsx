'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Download } from 'lucide-react'
import { exportCsvAction, exportDataAction, updateSettingsAction } from '@/app/actions/settings'
import { requestNotificationPermission } from '@/lib/timer-feedback'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { ACTION_ERROR_MESSAGE } from '@/lib/action-error'
import { todayInAppTz } from '@/lib/utils'

type ErrorSection = 'timer' | 'export'

const EXPORT_ERROR_MESSAGE = 'Не вдалося експортувати дані. Спробуй ще раз.'

interface SettingsFormProps {
  timerSoundEnabled: boolean
  timerVibrationEnabled: boolean
}

export const SettingsForm = ({
  timerSoundEnabled,
  timerVibrationEnabled,
}: SettingsFormProps) => {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [form, setForm] = useState({
    timerSoundEnabled,
    timerVibrationEnabled,
  })
  const [error, setError] = useState<{ section: ErrorSection; message: string } | null>(null)

  const errorFor = (section: ErrorSection) =>
    error?.section === section ? (
      <p className="text-sm text-orange-400" role="alert">
        {error.message}
      </p>
    ) : null

  const handleSaveTimer = () => {
    setError(null)
    startTransition(async () => {
      try {
        await updateSettingsAction({
          timerSoundEnabled: form.timerSoundEnabled,
          timerVibrationEnabled: form.timerVibrationEnabled,
        })
        router.refresh()
      } catch {
        setError({ section: 'timer', message: ACTION_ERROR_MESSAGE })
      }
    })
  }

  const handleExport = async () => {
    setError(null)
    let data
    try {
      data = await exportDataAction()
    } catch {
      setError({ section: 'export', message: EXPORT_ERROR_MESSAGE })
      return
    }
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `gym-tracker-backup-${todayInAppTz()}.json`
    a.click()
    URL.revokeObjectURL(url)
  }

  const handleExportCsv = async () => {
    setError(null)
    let csv
    try {
      csv = await exportCsvAction()
    } catch {
      setError({ section: 'export', message: EXPORT_ERROR_MESSAGE })
      return
    }
    const blob = new Blob([csv], { type: 'text/csv' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `gym-sessions-${todayInAppTz()}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  const handleNotifications = async () => {
    await requestNotificationPermission()
  }

  return (
    <div className="flex min-w-0 flex-col gap-6 pb-24">
      <Card>
        <CardHeader>
          <CardTitle>Таймер</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <label className="flex min-h-11 items-center gap-3 text-sm">
            <input
              type="checkbox"
              checked={form.timerSoundEnabled}
              onChange={(e) => setForm((f) => ({ ...f, timerSoundEnabled: e.target.checked }))}
              className="h-6 w-6 accent-amber-400"
            />
            Звук наприкінці відпочинку
          </label>
          <label className="flex min-h-11 items-center gap-3 text-sm">
            <input
              type="checkbox"
              checked={form.timerVibrationEnabled}
              onChange={(e) =>
                setForm((f) => ({ ...f, timerVibrationEnabled: e.target.checked }))
              }
              className="h-6 w-6 accent-amber-400"
            />
            Вібрація
          </label>
          <Button type="button" variant="secondary" className="touch-target h-12" onClick={handleNotifications}>
            Дозволити сповіщення
          </Button>
          <Button
            onClick={handleSaveTimer}
            disabled={pending}
            className="touch-target h-12"
          >
            Зберегти таймер
          </Button>
          {errorFor('timer')}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Резервна копія</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-2">
          <Button variant="outline" onClick={handleExport} className="touch-target h-12 w-full">
            <Download className="h-4 w-4" aria-hidden="true" />
            Експорт JSON
          </Button>
          <Button variant="outline" onClick={handleExportCsv} className="touch-target h-12 w-full">
            Експорт історії CSV
          </Button>
          {errorFor('export')}
        </CardContent>
      </Card>
    </div>
  )
}
