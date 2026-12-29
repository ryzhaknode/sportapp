'use client'

import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'

interface ExerciseChartProps {
  data: { label: string; value: number }[]
  name: string
}

export const ExerciseChart = ({ data, name }: ExerciseChartProps) => {
  const values = data.map((d) => d.value)
  const pad = Math.max(1, (Math.max(...values) - Math.min(...values)) * 0.2)
  const domain = [
    Math.max(0, Math.floor(Math.min(...values) - pad)),
    Math.ceil(Math.max(...values) + pad),
  ]
  return (
    <div className="mt-4 h-48 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
          <CartesianGrid vertical={false} stroke="#2f333b" />
          <XAxis dataKey="label" stroke="#a9adb8" fontSize={12} tickLine={false} axisLine={false} minTickGap={24} />
          <YAxis domain={domain} stroke="#a9adb8" fontSize={12} width={36} tickLine={false} axisLine={false} />
          <Tooltip
            formatter={(value) => [String(value).replace('.', ','), name]}
            contentStyle={{ background: '#191b20', border: '1px solid #2f333b', borderRadius: 12 }}
          />
          <Line
            type="linear"
            dataKey="value"
            stroke="#fbbf24"
            strokeWidth={2}
            dot={{ r: 3.5, fill: '#fbbf24' }}
            isAnimationActive={false}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  )
}
