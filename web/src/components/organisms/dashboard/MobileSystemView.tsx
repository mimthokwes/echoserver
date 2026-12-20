import { useEffect, useMemo, useState } from 'react'
import { ArrowDown, ArrowUp, Check, RefreshCw } from 'lucide-react'
import type { AppsListResponse } from '../../../types/app'
import type { SystemStatus } from '../../../types/system'
import { formatBytesPerSec, formatGB, formatUptime } from '../../../utils/format'
import { CircularGauge } from '../../CircularGauge'

interface MobileSystemViewProps {
  hostname: string
  sys: SystemStatus | null
  appsData: AppsListResponse | null
  onOpenStats: () => void
  onRefresh: () => void
}

export function MobileSystemView({
  hostname,
  sys,
  appsData,
  onOpenStats,
  onRefresh,
}: MobileSystemViewProps) {
  const [now, setNow] = useState(() => new Date())
  const [ramHistory, setRamHistory] = useState<number[]>(() => {
    const base = Math.round(sys?.ram_percent ?? 0)
    return [
      Math.max(12, base - 16),
      Math.max(14, base - 10),
      Math.max(14, base - 12),
      Math.max(16, base - 6),
      Math.max(16, base - 8),
      Math.max(18, base - 3),
      Math.max(10, base),
    ]
  })

  useEffect(() => {
    if (sys?.ram_percent === undefined) return
    const next = Math.round(sys.ram_percent)
    setRamHistory((prev) => [...prev.slice(1), next])
  }, [sys?.ram_percent])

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

  const ramPercent = Math.round(sys?.ram_percent ?? 0)
  const ramTotalGb = sys ? formatGB(sys.ram_total_bytes) : '--'
  const ramUsedGb = sys
    ? formatGB((sys.ram_total_bytes * (sys.ram_percent ?? 0)) / 100)
    : '--'

  const storagePercent = Math.round(sys?.storage?.percent ?? 0)
  const storageUsedGb = sys?.storage ? formatGB(sys.storage.used_bytes) : '--'
  const storageTotalGb = sys?.storage ? formatGB(sys.storage.total_bytes) : '--'
  const storageHealthy = sys?.storage?.healthy !== false

  const apps = appsData?.apps ?? []

  return (
    <div className="md:hidden flex flex-col gap-3">
      {/* Host Hero Card */}
      <section className="rounded-2xl border border-[#24324a] bg-[#151e32]/85 p-4 flex flex-col gap-3.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[10px] font-mono font-semibold tracking-wider text-slate-400 uppercase">
            SYSTEM · {hostname}
          </span>
          <span className="rounded-full bg-emerald-500/15 px-2.5 py-1 text-[11px] font-semibold text-emerald-300">
            {sys ? `Up ${formatUptime(sys.uptime_seconds)}` : 'Online'}
          </span>
        </div>

        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0 flex flex-col gap-1">
            <div className="text-2xl font-bold tracking-tight text-slate-50">
              {timeStr}
            </div>
            <div className="text-xs text-slate-300">
              Load {sys ? sys.load_avg_1m.toFixed(2) : '--'} · Temp{' '}
              {sys?.temp_celsius != null ? `${Math.round(sys.temp_celsius)}°C` : '--°C'}
            </div>
            <div className="flex items-center gap-3 text-[11px] font-mono text-blue-400 mt-0.5">
              <span className="inline-flex items-center gap-0.5">
                <ArrowDown className="h-3 w-3" aria-hidden="true" />
                {sys ? formatBytesPerSec(sys.net_rx_bytes_sec) : '0 B/s'}
              </span>
              <span className="inline-flex items-center gap-0.5">
                <ArrowUp className="h-3 w-3" aria-hidden="true" />
                {sys ? formatBytesPerSec(sys.net_tx_bytes_sec) : '0 B/s'}
              </span>
            </div>
          </div>

          <CircularGauge
            percent={sys?.cpu_percent ?? 0}
            color="#3b82f6"
            label="CPU"
            sublabel={
              sys?.temp_celsius != null
                ? `${Math.round(sys.temp_celsius)}°C`
                : '--°C'
            }
          />
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onOpenStats}
            className="h-11 px-4 rounded-full bg-[#2563eb] hover:bg-[#1d4ed8] text-xs font-semibold text-white transition-colors cursor-pointer"
          >
            Live Stats
          </button>
          <button
            type="button"
            onClick={onRefresh}
            className="h-11 px-4 rounded-full border border-[#334155] bg-[#1e293b] hover:bg-[#273549] text-xs font-semibold text-slate-200 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Refresh
          </button>
        </div>
      </section>

      {/* 2-Column Memory & Storage */}
      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-2xl border border-[#24324a] bg-[#151e32]/85 p-3.5 flex flex-col justify-between gap-2.5">
          <span className="text-[10px] font-mono font-semibold text-slate-400">
            MEMORY (RAM)
          </span>
          <div className="flex items-baseline gap-1.5">
            <span className="text-2xl font-bold text-slate-50">{ramPercent}%</span>
            <span className="text-[11px] text-slate-400">
              {ramUsedGb}/{ramTotalGb} GB
            </span>
          </div>
          <div className="flex items-end gap-1.5 h-7">
            {ramHistory.map((pct, i) => {
              const barHeight = Math.max(8, Math.min(28, Math.round((pct / 100) * 28)))
              const colorClass =
                i < 2
                  ? 'bg-[#1e3a8a]'
                  : i < 4
                    ? 'bg-[#1d4ed8]'
                    : i < 6
                      ? 'bg-[#2563eb]'
                      : 'bg-[#60a5fa]'
              return (
                <span
                  key={i}
                  style={{ height: `${barHeight}px` }}
                  className={`w-2 rounded-[3px] transition-all duration-300 ${colorClass}`}
                />
              )
            })}
          </div>
        </div>

        <div className="rounded-2xl border border-[#24324a] bg-[#151e32]/85 p-3.5 flex flex-col justify-between gap-2.5">
          <span className="text-[10px] font-mono font-semibold text-slate-400">
            ROOT STORAGE
          </span>
          <div className="flex items-baseline gap-1.5">
            <span className="text-2xl font-bold text-slate-50">
              {storagePercent}%
            </span>
            <span className="text-[11px] text-slate-400">
              {storageUsedGb}/{storageTotalGb} GB
            </span>
          </div>
          <div className="h-2 w-full rounded-full bg-[#090d16] overflow-hidden">
            <div
              className="h-full rounded-full bg-[#38bdf8] transition-all duration-500"
              style={{ width: `${Math.min(100, storagePercent)}%` }}
            />
          </div>
          <span
            className={`text-[11px] font-semibold ${
              storageHealthy ? 'text-emerald-300' : 'text-amber-300'
            }`}
          >
            {storageHealthy ? 'Healthy' : 'High usage'}
          </span>
        </div>
      </div>

      {/* Docker Containers List */}
      <section className="flex flex-col gap-2">
        <div className="flex items-center justify-between px-0.5 pt-1">
          <h2 className="text-sm font-semibold text-slate-100">
            Docker Containers
          </h2>
          <span className="text-xs text-slate-400">
            {appsData
              ? `${appsData.running_containers} of ${appsData.total_containers} running`
              : 'Loading...'}
          </span>
        </div>

        {apps.length === 0 ? (
          <div className="rounded-xl border border-[#24324a] bg-[#151e32]/60 px-4 py-5 text-center text-xs text-slate-400">
            No Docker apps installed yet.
          </div>
        ) : (
          apps.map((app, idx) => {
            const allUp = app.total_count > 0 && app.running_count === app.total_count
            return (
              <button
                key={app.id}
                type="button"
                onClick={onOpenStats}
                className="w-full min-h-[58px] rounded-xl border border-[#24324a] bg-[#151e32]/85 hover:bg-[#1a253d] px-3 py-2.5 flex items-center gap-3 text-left transition-colors cursor-pointer"
              >
                <span className="h-8 w-8 shrink-0 rounded-lg border border-[#24324a] bg-[#090d16] flex items-center justify-center text-[11px] font-mono font-semibold text-slate-400">
                  {String(idx + 1).padStart(2, '0')}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-semibold text-slate-100 truncate">
                    {app.name}
                  </div>
                  <div className="text-[11px] font-mono text-slate-400 truncate">
                    {app.running_count}/{app.total_count} up
                    {app.url_port ? ` · :${app.url_port}` : ''}
                  </div>
                </div>
                <span
                  className={`h-6 w-6 shrink-0 rounded-full flex items-center justify-center ${
                    allUp
                      ? 'bg-emerald-500 text-emerald-950'
                      : 'bg-amber-500/20 text-amber-300'
                  }`}
                >
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
              </button>
            )
          })
        )}
      </section>
    </div>
  )
}
