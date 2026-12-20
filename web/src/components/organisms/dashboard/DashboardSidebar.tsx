import type { AppsListResponse } from '../../../types/app'
import type { SystemStatus } from '../../../types/system'
import { ClockCard } from '../../molecules/status/ClockCard'
import { DockerSummaryCard } from '../../molecules/status/DockerSummaryCard'
import { StorageSummaryCard } from '../../molecules/status/StorageSummaryCard'
import { SystemStatusCard } from '../../molecules/status/SystemStatusCard'

interface DashboardSidebarProps {
  sys: SystemStatus | null
  appsData: AppsListResponse | null
  onOpenStats: () => void
}

export function DashboardSidebar({
  sys,
  appsData,
  onOpenStats,
}: DashboardSidebarProps) {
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
