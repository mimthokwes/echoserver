import { useEffect, useMemo, useRef, useState } from 'react'
import { apiFetch } from '../api/client'
import { AddAppModal } from '../components/AddAppModal'
import { DockerLiveStatsModal } from '../components/DockerLiveStatsModal'
import { FilesManagerModal } from '../components/FilesManagerModal'
import { ManageAppModal } from '../components/ManageAppModal'
import type { DockraSettings } from '../components/SystemSettingsMenu'
import { SearchBar } from '../components/molecules/SearchBar'
import { AppsGrid } from '../components/organisms/dashboard/AppsGrid'
import { DashboardSidebar } from '../components/organisms/dashboard/DashboardSidebar'
import { DashboardTopBar } from '../components/organisms/dashboard/DashboardTopBar'
import { useApps } from '../hooks/useApps'
import { useSystemStream } from '../hooks/useSystemStream'
import type { AppSummary } from '../types/app'

interface DashboardPageProps {
  hostname: string
  ip: string
  username: string
  onUsernameUpdated: (nextUsername: string) => void
  onLogout: () => void
}

export function DashboardPage({
  hostname,
  ip,
  username,
  onUsernameUpdated,
  onLogout,
}: DashboardPageProps) {
  const sys = useSystemStream()
  const { appsData, refreshApps } = useApps()
  const [settings, setSettings] = useState<DockraSettings>({
    show_search_bar: true,
    webui_port: 7000,
    has_wallpaper: false,
    wallpaper_opacity: 72,
    automount_usb: true,
    version: '0.1.0',
  })
  const [wallpaperRev, setWallpaperRev] = useState(0)
  const [search, setSearch] = useState('')
  const [managedApp, setManagedApp] = useState<AppSummary | null>(null)
  const [addAppOpen, setAddAppOpen] = useState(false)
  const [statsOpen, setStatsOpen] = useState(false)
  const [filesOpen, setFilesOpen] = useState(false)
  const [toastError, setToastError] = useState<string | null>(null)
  const searchRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    apiFetch<DockraSettings>('/api/settings')
      .then(setSettings)
      .catch(() => {})
  }, [])

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        searchRef.current?.focus()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  const filteredApps = useMemo(() => {
    const list = appsData?.apps ?? []
    const q = search.trim().toLowerCase()
    if (!q) return list
    return list.filter((a) => a.name.toLowerCase().includes(q))
  }, [appsData, search])

  const showFilesCard =
    !search.trim() || 'files'.includes(search.trim().toLowerCase())

  const bgStyle = settings.has_wallpaper
    ? {
        backgroundImage: `linear-gradient(rgba(9, 13, 22, ${settings.wallpaper_opacity / 100}), rgba(9, 13, 22, ${settings.wallpaper_opacity / 100})), url(/api/wallpaper?v=${wallpaperRev})`,
        backgroundSize: 'cover',
        backgroundPosition: 'center',
        backgroundAttachment: 'fixed',
      }
    : undefined

  return (
    <div
      style={bgStyle}
      className="h-screen overflow-hidden bg-[#090d16] text-slate-100 flex flex-col"
    >
      <DashboardTopBar
        hostname={hostname}
        ip={ip}
        username={username}
        settings={settings}
        onSettingsChange={setSettings}
        onWallpaperUpdated={() => setWallpaperRev((r) => r + 1)}
        onUsernameUpdated={onUsernameUpdated}
        onLogout={onLogout}
      />

      <div className="flex-1 min-h-0 px-6 pb-5 pt-1 flex flex-col md:flex-row gap-6 max-w-7xl w-full mx-auto overflow-hidden">
        <DashboardSidebar
          sys={sys}
          appsData={appsData}
          onOpenStats={() => setStatsOpen(true)}
        />

        <main className="flex-1 min-w-0 min-h-0 flex flex-col">
          {settings.show_search_bar && (
            <SearchBar ref={searchRef} value={search} onChange={setSearch} />
          )}

          <AppsGrid
            apps={filteredApps}
            showFilesCard={showFilesCard}
            hostIp={ip}
            onOpenFiles={() => setFilesOpen(true)}
            onOpenAddApp={() => setAddAppOpen(true)}
            onActionComplete={refreshApps}
            onManageApp={setManagedApp}
            onError={setToastError}
          />

          {toastError && (
            <div className="fixed bottom-5 right-5 z-50 rounded-xl border border-red-500/30 bg-[#111827] px-4 py-2.5 text-xs text-red-300 shadow-2xl flex items-center gap-3">
              <span>{toastError}</span>
              <button
                type="button"
                onClick={() => setToastError(null)}
                className="text-slate-400 hover:text-slate-200 cursor-pointer"
              >
                ×
              </button>
            </div>
          )}
        </main>
      </div>

      <ManageAppModal
        app={managedApp}
        hostIp={ip}
        onClose={() => setManagedApp(null)}
        onSaved={refreshApps}
      />
      <AddAppModal
        open={addAppOpen}
        onClose={() => setAddAppOpen(false)}
        onCreated={refreshApps}
      />
      <DockerLiveStatsModal
        open={statsOpen}
        onClose={() => setStatsOpen(false)}
      />
      <FilesManagerModal
        open={filesOpen}
        onClose={() => setFilesOpen(false)}
      />
    </div>
  )
}
