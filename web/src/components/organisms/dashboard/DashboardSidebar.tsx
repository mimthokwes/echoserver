import { useSystemStream } from '../../../hooks/useSystemStream'
import type { AppsListResponse } from '../../../types/app'
import { ClockCard } from '../../molecules/status/ClockCard'
import { DockerSummaryCard } from '../../molecules/status/DockerSummaryCard'
import { StorageSummaryCard } from '../../molecules/status/StorageSummaryCard'
import { SystemStatusCard } from '../../molecules/status/SystemStatusCard'

interface DashboardSidebarProps {
  appsData: AppsListResponse | null
  onOpenStats: () => void
}

export function DashboardSidebar({
  appsData,
  onOpenStats,
}: DashboardSidebarProps) {
  const sys = useSystemStream()

  return (
    <aside className="w-full md:w-72 shrink-0 flex flex-col gap-3 overflow-y-auto pr-0.5">
      <ClockCard
        uptimeSeconds={sys?.uptime_seconds}
        loadAvg1m={sys?.load_avg_1m}
      />
      <SystemStatusCard sys={sys} />
      <StorageSummaryCard storage={sys?.storage} />
      <DockerSummaryCard appsData={appsData} onOpenStats={onOpenStats} />
    </aside>
  )
}
