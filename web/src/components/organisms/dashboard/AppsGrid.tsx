import { Plus } from 'lucide-react'
import type { AppSummary } from '../../../types/app'
import { AppCard } from '../../molecules/AppCard'
import { FilesAppCard } from '../../molecules/FilesAppCard'

interface AppsGridProps {
  apps: AppSummary[]
  showFilesCard: boolean
  hostIp: string
  onOpenFiles: () => void
  onOpenAddApp: () => void
  onActionComplete: () => void
  onManageApp: (app: AppSummary) => void
  onError: (msg: string) => void
}

export function AppsGrid({
  apps,
  showFilesCard,
  hostIp,
  onOpenFiles,
  onOpenAddApp,
  onActionComplete,
  onManageApp,
  onError,
}: AppsGridProps) {
  return (
    <>
      <div className="shrink-0 flex items-center justify-between mb-3.5">
        <h2 className="text-base font-semibold text-slate-100">Apps</h2>
        <button
          type="button"
          title="Add App"
          onClick={onOpenAddApp}
          className="h-8 w-8 rounded-lg hover:bg-[#1e293b]/80 flex items-center justify-center text-slate-200 transition-colors cursor-pointer"
        >
          <Plus className="h-4 w-4" />
        </button>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto pr-1">
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4 content-start pb-2">
          {showFilesCard && <FilesAppCard onClick={onOpenFiles} />}

          {apps.map((app) => (
            <AppCard
              key={app.id}
              app={app}
              hostIp={hostIp}
              onActionComplete={onActionComplete}
              onManage={onManageApp}
              onError={onError}
            />
          ))}
        </div>
      </div>
    </>
  )
}
