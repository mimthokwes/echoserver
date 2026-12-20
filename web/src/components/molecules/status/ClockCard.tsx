import { useEffect, useMemo, useState } from 'react'
import { formatUptime } from '../../../utils/format'

interface ClockCardProps {
  uptimeSeconds?: number
  loadAvg1m?: number
}

export function ClockCard({ uptimeSeconds, loadAvg1m }: ClockCardProps) {
  const [now, setNow] = useState(() => new Date())

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 15_000)
    return () => clearInterval(timer)
  }, [])

  const timeStr = useMemo(
    () =>
      now.toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      }),
    [now],
  )

  const dateStr = useMemo(
    () =>
      now.toLocaleDateString('en-US', {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
      }),
    [now],
  )

  return (
    <div
      data-surface="interactive"
      className="rounded-2xl border border-white/15 bg-[#182234]/40 backdrop-blur-[4px] px-4 py-3.5"
    >
      <div className="text-2xl font-bold tracking-tight text-slate-50">
        {timeStr}
      </div>
      <div className="text-[11px] text-slate-300/80 mt-0.5">
        {dateStr}
        {uptimeSeconds !== undefined && loadAvg1m !== undefined
          ? ` · ${formatUptime(uptimeSeconds)} · Load ${loadAvg1m.toFixed(2)}`
          : ''}
      </div>
    </div>
  )
}
