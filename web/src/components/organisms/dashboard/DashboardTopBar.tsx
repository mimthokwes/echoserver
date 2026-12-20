import { AccountMenu } from '../../AccountMenu'
import { DockraLogo } from '../../DockraLogo'
import {
  SystemSettingsMenu,
  type DockraSettings,
} from '../../SystemSettingsMenu'

interface DashboardTopBarProps {
  hostname: string
  ip: string
  username: string
  settings: DockraSettings
  onSettingsChange: (next: DockraSettings) => void
  onWallpaperUpdated: () => void
  onUsernameUpdated: (nextUsername: string) => void
  onLogout: () => void
}

export function DashboardTopBar({
  hostname,
  ip,
  username,
  settings,
  onSettingsChange,
  onWallpaperUpdated,
  onUsernameUpdated,
  onLogout,
}: DashboardTopBarProps) {
  return (
    <header className="h-14 shrink-0 px-6 flex items-center justify-between gap-4 max-w-7xl w-full mx-auto">
      <div data-surface="interactive" className="flex items-center gap-2">
        <SystemSettingsMenu
          settings={settings}
          onSettingsChange={onSettingsChange}
          onWallpaperUpdated={onWallpaperUpdated}
        />
        <AccountMenu
          username={username}
          onUsernameUpdated={onUsernameUpdated}
          onLogout={onLogout}
        />
      </div>

      <div data-surface="interactive" className="flex items-center gap-2.5 shrink-0">
        <DockraLogo size={32} />
        <div className="leading-tight">
          <div className="text-sm font-semibold text-slate-50">Dockra</div>
          <div className="text-[11px] text-slate-400 font-mono">
            {hostname} · {ip}
          </div>
        </div>
      </div>
    </header>
  )
}
