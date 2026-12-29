import { useEffect, useMemo, useState } from 'react'
import { Activity, ArrowDown, ArrowUp, Check, Power, RefreshCw, Trash2 } from 'lucide-react'
import { apiFetch } from '../../../api/client'
import { useSystemStream } from '../../../hooks/useSystemStream'
import type { AppsListResponse } from '../../../types/app'
import { formatBytesPerSec, formatFileSize, formatGB, formatUptime } from '../../../utils/format'
import { AppIcon } from '../../AppIcon'
import { CircularGauge } from '../../CircularGauge'

interface MobileSystemViewProps {
  hostname: string
  appsData: AppsListResponse | null
  onOpenStats: () => void
  onRefresh: () => void
  onNotice: (msg: string) => void
  onError: (msg: string) => void
}

const RAM_BAR_STEPS = [10, 13, 16, 19, 22, 25, 28]
const RAM_BAR_COLORS = [
  'bg-[#1e3a8a]',
  'bg-[#1e3a8a]',
  'bg-[#1d4ed8]',
  'bg-[#2563eb]',
  'bg-[#2563eb]',
  'bg-[#3b82f6]',
  'bg-[#60a5fa]',
]

export function MobileSystemView({
  hostname,
  appsData,
  onOpenStats,
  onRefresh,
  onNotice,
  onError,
}: MobileSystemViewProps) {
  const sys = useSystemStream()
  const [now, setNow] = useState(() => new Date())
  const [pruning, setPruning] = useState(false)

  const handlePruneImages = async () => {
    if (pruning) return
    setPruning(true)
    try {
      const res = await apiFetch<{
        ok: boolean
        deleted_count: number
        reclaimed_bytes: number
      }>('/api/apps/images/prune', { method: 'POST' })
      if (res.deleted_count > 0) {
        const plural = res.deleted_count === 1 ? 'image' : 'images'
        onNotice(
          `Pruned ${res.deleted_count} unused ${plural} (freed ${formatFileSize(res.reclaimed_bytes)})`,
        )
      } else {
        onNotice('No unused images to prune')
      }
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to prune images')
    } finally {
      setPruning(false)
    }
  }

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
  const storageUsedGb = sys?.storage ? formatGB(sys.storage.used_bytes, 0) : '--'
  const storageTotalGb = sys?.storage ? formatGB(sys.storage.total_bytes, 0) : '--'
  const storageHealthy = sys?.storage?.healthy !== false

  const containers = appsData?.containers ?? []

  return (
    <div className="md:hidden flex flex-col gap-3 pb-[calc(9rem+env(safe-area-inset-bottom))]">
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
            {RAM_BAR_STEPS.map((barHeight, i) => {
              const activeBars = Math.max(1, Math.round((ramPercent / 100) * 7))
              const active = i < activeBars
              return (
                <span
                  key={i}
                  style={{ height: `${barHeight}px` }}
                  className={`w-2 rounded-[3px] transition-colors duration-300 ${
                    active
                      ? RAM_BAR_COLORS[i]
                      : 'bg-[#0f172a] border border-[#24324a]'
                  }`}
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
          </div>
          <div className="h-2 w-full rounded-full bg-[#090d16] overflow-hidden">
            <div
              className="h-full rounded-full bg-[#38bdf8] transition-all duration-500"
              style={{ width: `${Math.min(100, storagePercent)}%` }}
            />
          </div>
          <div className="flex items-center justify-between gap-2 text-[11px]">
            <span
              className={`font-semibold shrink-0 ${
                storageHealthy ? 'text-emerald-300' : 'text-amber-300'
              }`}
            >
              {storageHealthy ? 'Healthy' : 'High'}
            </span>
            <span className="text-slate-400 font-mono truncate">
              {storageUsedGb}/{storageTotalGb} GB
            </span>
          </div>
        </div>
      </div>

      {/* Quick Actions */}
      <section className="rounded-2xl border border-[#24324a] bg-[#151e32]/85 p-2.5 grid grid-cols-3 gap-2">
        <button
          type="button"
          onClick={onOpenStats}
          className="h-11 px-2.5 rounded-xl bg-[#2563eb] hover:bg-[#1d4ed8] text-xs font-semibold text-white inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
        >
          <Activity className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span className="truncate">Live Stats</span>
        </button>
        <button
          type="button"
          onClick={onRefresh}
          className="h-11 px-2.5 rounded-xl border border-[#334155] bg-[#1e293b] hover:bg-[#273549] text-xs font-semibold text-slate-200 inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
        >
          <RefreshCw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span className="truncate">Refresh</span>
        </button>
        <button
          type="button"
          onClick={handlePruneImages}
          disabled={pruning}
          className="h-11 px-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 hover:bg-amber-500/20 disabled:opacity-60 text-xs font-semibold text-amber-300 inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
        >
          <Trash2
            className={`h-3.5 w-3.5 shrink-0 ${pruning ? 'animate-pulse' : ''}`}
            aria-hidden="true"
          />
          <span className="truncate">{pruning ? 'Pruning...' : 'Prune Img'}</span>
        </button>
      </section>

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

        {containers.length === 0 ? (
          <div className="rounded-xl border border-[#24324a] bg-[#151e32]/60 px-4 py-5 text-center text-xs text-slate-400">
            No Docker containers found.
          </div>
        ) : (
          containers.map((container) => (
            <button
              key={container.id}
              type="button"
              onClick={onOpenStats}
              className="w-full min-h-[58px] rounded-xl border border-[#24324a] bg-[#151e32]/85 hover:bg-[#1a253d] px-3 py-2.5 flex items-center gap-3 text-left transition-colors cursor-pointer"
            >
              <AppIcon
                name={container.name}
                images={container.image ? [container.image] : []}
                size="sm"
              />
              <div className="min-w-0 flex-1">
                <div className="text-sm font-semibold text-slate-100 truncate">
                  {container.name}
                </div>
                <div className="text-[11px] font-mono text-slate-400 truncate">
                  {container.state}
                  {container.port ? ` · :${container.port}` : ''}
                  {container.app_id && container.app_id !== container.name
                    ? ` · ${container.app_id}`
                    : ''}
                </div>
              </div>
              <span
                className={`h-6 w-6 shrink-0 rounded-full flex items-center justify-center ${
                  container.running
                    ? 'bg-emerald-500 text-emerald-950'
                    : 'bg-amber-500/20 text-amber-300'
                }`}
              >
                {container.running ? (
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <Power className="h-3.5 w-3.5" aria-hidden="true" />
                )}
              </span>
            </button>
          ))
        )}
      </section>
    </div>
  )
}
