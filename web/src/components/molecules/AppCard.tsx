import type { AppSummary } from '../../types/app'
import { AppCardMenu } from '../AppCardMenu'
import { AppIcon } from '../AppIcon'

interface AppCardProps {
  app: AppSummary
  hostIp: string
  onActionComplete: () => void
  onManage: (app: AppSummary) => void
  onError: (msg: string) => void
}

export function AppCard({
  app,
  hostIp,
  onActionComplete,
  onManage,
  onError,
}: AppCardProps) {
  return (
    <div
      data-surface="interactive"
      onClick={() => {
        if (app.url_port) {
          window.open(`http://${hostIp}:${app.url_port}`, '_blank', 'noopener')
        }
      }}
      className="group relative rounded-2xl border border-white/15 bg-[#1e293b]/35 backdrop-blur-[4px] hover:border-white/25 hover:bg-[#1e293b]/50 p-4 md:p-6 flex flex-col items-center justify-center min-h-[184px] sm:min-h-[196px] md:min-h-[200px] transition-colors cursor-pointer"
    >
      <AppCardMenu
        app={app}
        hostIp={hostIp}
        onActionComplete={onActionComplete}
        onManage={onManage}
        onError={onError}
      />

      <AppIcon
        name={app.name}
        iconUrl={app.icon_url}
        images={app.images}
        initials={app.initials}
        color={app.color}
      />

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
