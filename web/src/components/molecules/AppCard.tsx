import type { AppSummary } from '../../types/app'
import { AppCardMenu } from '../AppCardMenu'
import { AppIcon } from '../AppIcon'

interface AppCardProps {
  app: AppSummary
  hostIp: string
  isSelected: boolean
  onSelect: () => void
  onActionComplete: () => void
  onManage: (app: AppSummary) => void
  onError: (msg: string) => void
}

export function AppCard({
  app,
  hostIp,
  isSelected,
  onSelect,
  onActionComplete,
  onManage,
  onError,
}: AppCardProps) {
  function handleOpenApp(e: React.MouseEvent) {
    e.stopPropagation()
    if (app.url_port) {
      window.open(`http://${hostIp}:${app.url_port}`, '_blank', 'noopener')
    }
  }

  return (
    <div
      data-surface="interactive"
      data-app-card={app.id}
      onClick={onSelect}
      className={`group relative rounded-2xl border backdrop-blur-[4px] p-4 md:p-6 flex flex-col items-center justify-center min-h-[184px] sm:min-h-[196px] md:min-h-[200px] transition-colors ${
        isSelected
          ? 'z-30 border-white/30 bg-[#1e293b]/55'
          : 'border-white/15 bg-[#1e293b]/35 hover:border-white/25 hover:bg-[#1e293b]/50'
      }`}
    >
      <AppCardMenu
        app={app}
        hostIp={hostIp}
        visible={isSelected}
        onActionComplete={onActionComplete}
        onManage={onManage}
        onError={onError}
      />

      {app.url_port ? (
        <button
          type="button"
          onClick={handleOpenApp}
          title={`Open ${app.name} (:${app.url_port})`}
          aria-label={`Open ${app.name}`}
          className="rounded-2xl p-1.5 -m-1.5 transition-transform hover:scale-105 active:scale-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400/70 cursor-pointer"
        >
          <AppIcon
            name={app.name}
            iconUrl={app.icon_url}
            images={app.images}
            initials={app.initials}
            color={app.color}
          />
        </button>
      ) : (
        <AppIcon
          name={app.name}
          iconUrl={app.icon_url}
          images={app.images}
          initials={app.initials}
          color={app.color}
        />
      )}

      {app.total_count > 0 && (
        <span
          className={`mt-2.5 rounded-full px-2 py-0.5 text-[10px] font-medium ${
            app.running_count === app.total_count
              ? 'bg-emerald-500/20 text-emerald-300'
              : 'bg-amber-500/20 text-amber-300'
          }`}
        >
          {app.running_count}/{app.total_count}
        </span>
      )}

      <span className="mt-1.5 text-sm font-medium text-slate-100 text-center truncate max-w-full">
        {app.name}
      </span>
    </div>
  )
}
