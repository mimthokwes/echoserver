import { useEffect, useState } from 'react'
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
  onCheckUpdateApp: (app: AppSummary) => void
  onError: (msg: string) => void
  onNotice?: (msg: string) => void
}

export function AppsGrid({
  apps,
  showFilesCard,
  hostIp,
  onOpenFiles,
  onOpenAddApp,
  onActionComplete,
  onManageApp,
  onCheckUpdateApp,
  onError,
  onNotice,
}: AppsGridProps) {
  const [activeAppId, setActiveAppId] = useState<string | null>(null)

  useEffect(() => {
    if (!activeAppId) return
    const onOutside = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null
      if (target?.closest('[data-app-card], [data-app-menu-sheet]')) return
      setActiveAppId(null)
    }
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActiveAppId(null)
    }
    document.addEventListener('mousedown', onOutside)
    window.addEventListener('keydown', onEsc)
    return () => {
      document.removeEventListener('mousedown', onOutside)
      window.removeEventListener('keydown', onEsc)
    }
  }, [activeAppId])

  return (
    <>
      <div className="shrink-0 flex items-center justify-between mb-3.5">
        <h2 className="text-base font-semibold text-slate-100">Apps</h2>
        <button
          type="button"
          title="Add App"
          aria-label="Add App"
          onClick={onOpenAddApp}
          className="h-11 w-11 md:h-8 md:w-8 rounded-xl md:rounded-lg bg-[#2563eb] md:bg-transparent hover:bg-[#1d4ed8] md:hover:bg-[#1e293b]/80 flex items-center justify-center text-white md:text-slate-200 transition-colors cursor-pointer"
        >
          <Plus className="h-5 w-5 md:h-4 md:w-4" />
        </button>
      </div>

      <div className="md:flex-1 md:min-h-0 md:overflow-y-auto pr-1">
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4 content-start pb-[calc(9rem+env(safe-area-inset-bottom))] md:pb-2">
          {showFilesCard && <FilesAppCard onClick={onOpenFiles} />}

          {apps.map((app) => (
            <AppCard
              key={app.id}
              app={app}
              hostIp={hostIp}
              isSelected={activeAppId === app.id}
              onSelect={() =>
                setActiveAppId((prev) => (prev === app.id ? null : app.id))
              }
              onActionComplete={onActionComplete}
              onManage={onManageApp}
              onCheckUpdate={onCheckUpdateApp}
              onError={onError}
              onNotice={onNotice}
            />
          ))}
        </div>
      </div>
    </>
  )
}
