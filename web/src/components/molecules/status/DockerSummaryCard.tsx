import { ArrowRight } from 'lucide-react'
import type { AppsListResponse } from '../../../types/app'

interface DockerSummaryCardProps {
  appsData: AppsListResponse | null
  onOpenStats: () => void
}

export function DockerSummaryCard({
  appsData,
  onOpenStats,
}: DockerSummaryCardProps) {
  return (
    <div
      data-surface="interactive"
      className="rounded-2xl border border-white/15 bg-[#182234]/40 backdrop-blur-[4px] px-4 py-3.5 flex items-center justify-between"
    >
      <div>
        <div className="text-xs font-semibold text-slate-100">Docker</div>
        <div className="text-[11px] text-slate-300/80 mt-0.5">
          {appsData
            ? `${appsData.total_apps} Apps · ${appsData.running_containers}/${appsData.total_containers} Up`
            : 'Loading...'}
        </div>
      </div>
      <button
        type="button"
        onClick={onOpenStats}
        className="inline-flex items-center gap-1 text-xs font-medium text-blue-400 hover:text-blue-300 cursor-pointer"
      >
        Stats
        <ArrowRight className="h-3.5 w-3.5" />
      </button>
    </div>
  )
}
