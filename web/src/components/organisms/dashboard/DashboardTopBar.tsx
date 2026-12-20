import { AccountMenu } from '../../AccountMenu'
import { EchoServerLogo } from '../../EchoServerLogo'
import {
  SystemSettingsMenu,
  type EchoServerSettings,
} from '../../SystemSettingsMenu'
import type { UpdateCheckResult } from '../../UpdateModal'

interface DashboardTopBarProps {
  hostname: string
  ip: string
  username: string
  settings: EchoServerSettings
  onSettingsChange: (next: EchoServerSettings) => void
  onWallpaperUpdated: () => void
  onUsernameUpdated: (nextUsername: string) => void
  onLogout: () => void
  onUpdateAvailable?: (info: UpdateCheckResult) => void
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
  onUpdateAvailable,
}: DashboardTopBarProps) {
  return (
    <header className="h-14 shrink-0 px-4 md:px-6 flex items-center justify-between gap-4 max-w-7xl w-full mx-auto border-b border-[#1e293b]/70 md:border-b-0">
      <div
        data-surface="interactive"
        className="hidden md:flex items-center gap-2 order-last md:order-first"
      >
        <SystemSettingsMenu
          settings={settings}
          onSettingsChange={onSettingsChange}
          onWallpaperUpdated={onWallpaperUpdated}
          onUpdateAvailable={onUpdateAvailable}
        />
        <AccountMenu
          username={username}
          onUsernameUpdated={onUsernameUpdated}
          onLogout={onLogout}
        />
      </div>

      <div
        data-surface="interactive"
        className="flex items-center gap-2.5 shrink-0 order-first md:order-last"
      >
        <EchoServerLogo size={32} />
        <div className="leading-tight">
          <div className="text-sm font-semibold text-slate-50">EchoServer</div>
          <div className="hidden md:block text-[11px] text-slate-400 font-mono">
            {hostname} · {ip}
          </div>
        </div>
      </div>
    </header>
  )
}
