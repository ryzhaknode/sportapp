'use client'

import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import type { BodyWeightChartPoint } from '@/lib/db/body-weight'

interface BodyWeightChartProps {
  data: BodyWeightChartPoint[]
}

export const BodyWeightChart = ({ data }: BodyWeightChartProps) => {
  if (data.length === 0) return null

  const minY = Math.floor(Math.min(...data.map((d) => d.weightKg)) - 1)
  const maxY = Math.ceil(Math.max(...data.map((d) => d.weightKg)) + 1)

  return (
    <div className="h-56 w-full rounded-2xl bg-card p-2 pt-4">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data}>
          <CartesianGrid strokeDasharray="3 3" stroke="#2f333b" />
          <XAxis dataKey="label" stroke="#a9adb8" fontSize={11} />
          <YAxis domain={[minY, maxY]} stroke="#a9adb8" fontSize={11} width={36} />
          <Tooltip
            formatter={(value) => [`${value} кг`, 'Вага']}
            contentStyle={{ background: '#191b20', border: '1px solid #2f333b' }}
          />
          <Line
            type="monotone"
            dataKey="weightKg"
            stroke="#60a5fa"
            strokeWidth={2}
            dot={{ r: 4 }}
            activeDot={{ r: 6 }}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  )
}
