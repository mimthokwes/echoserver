import type { StorageSummary } from '../../../types/system'
import { formatGB } from '../../../utils/format'
import { Badge } from '../../ui'

interface StorageSummaryCardProps {
  storage?: StorageSummary
}

export function StorageSummaryCard({ storage }: StorageSummaryCardProps) {
  return (
    <div
      data-surface="interactive"
      className="rounded-2xl border border-white/15 bg-[#182234]/40 backdrop-blur-[4px] px-4 py-3.5"
    >
      <div className="flex items-center justify-between mb-2.5">
        <span className="text-xs font-semibold text-slate-100">Storage</span>
        <Badge tone={storage?.healthy !== false ? 'success' : 'warning'}>
          {storage?.healthy !== false ? 'Healthy' : 'High'}
        </Badge>
      </div>
      <div className="h-1.5 w-full rounded-full bg-[#0f172a]/70 overflow-hidden">
        <div
          className="h-full rounded-full bg-[#38bdf8] transition-all duration-500"
          style={{ width: `${Math.min(100, storage?.percent ?? 0)}%` }}
        />
      </div>
      <div className="mt-2 flex items-center justify-between text-[11px]">
        <span className="text-slate-300/80">
          {storage?.label ?? 'Root Storage'}
        </span>
        <span className="text-slate-100 font-mono">
          {storage
            ? `${formatGB(storage.used_bytes)} / ${formatGB(storage.total_bytes)} GB (${Math.round(storage.percent)}%)`
            : '--'}
        </span>
      </div>
    </div>
  )
}
