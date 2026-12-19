import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Plus,
  Search,
} from 'lucide-react'
import { apiFetch } from '../api/client'
import { AccountMenu } from '../components/AccountMenu'
import { AddAppModal } from '../components/AddAppModal'
import { AppCardMenu } from '../components/AppCardMenu'
import { CircularGauge } from '../components/CircularGauge'
import { DockraLogo } from '../components/DockraLogo'
import { DockerLiveStatsModal } from '../components/DockerLiveStatsModal'
import { FilesAppLogo } from '../components/FilesAppLogo'
import { FilesManagerModal } from '../components/FilesManagerModal'
import { ManageAppModal } from '../components/ManageAppModal'
import {
  SystemSettingsMenu,
  type DockraSettings,
} from '../components/SystemSettingsMenu'
import { Badge } from '../components/ui'

export interface SystemStatus {
  cpu_percent: number
  temp_celsius: number | null
  ram_used_bytes: number
  ram_total_bytes: number
  ram_percent: number
  net_rx_bytes_sec: number
  net_tx_bytes_sec: number
  uptime_seconds: number
  load_avg_1m: number
  storage: {
    label: string
    used_bytes: number
    total_bytes: number
    percent: number
    healthy: boolean
  }
}

export interface AppSummary {
  id: string
  name: string
  initials: string
  color: string
  running_count: number
  total_count: number
  url_port: number | null
  has_compose: boolean
}

interface AppsListResponse {
  apps: AppSummary[]
  total_apps: number
  running_containers: number
  total_containers: number
  docker_available: boolean
}

interface DashboardPageProps {
  hostname: string
  ip: string
  username: string
  onUsernameUpdated: (nextUsername: string) => void
  onLogout: () => void
}

function formatBytesPerSec(bytes: number): string {
  if (bytes < 1024) return `${bytes} B/s`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB/s`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB/s`
}

function formatGB(bytes: number): string {
  return (bytes / (1024 * 1024 * 1024)).toFixed(2)
}

function formatUptime(secs: number): string {
  const days = Math.floor(secs / 86400)
  const hours = Math.floor((secs % 86400) / 3600)
  const mins = Math.floor((secs % 3600) / 60)
  if (days > 0) return `Up ${days}d ${hours}h`
  if (hours > 0) return `Up ${hours}h ${mins}m`
  return `Up ${mins}m`
}

export function DashboardPage({
  hostname,
  ip,
  username,
  onUsernameUpdated,
  onLogout,
}: DashboardPageProps) {
  const [now, setNow] = useState(() => new Date())
  const [sys, setSys] = useState<SystemStatus | null>(null)
  const [appsData, setAppsData] = useState<AppsListResponse | null>(null)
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

  const refreshApps = useCallback(() => {
    apiFetch<AppsListResponse>('/api/apps')
      .then(setAppsData)
      .catch(() => {})
  }, [])

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 15_000)
    return () => clearInterval(timer)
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

  useEffect(() => {
    apiFetch<SystemStatus>('/api/system/status')
      .then(setSys)
      .catch(() => {})
    apiFetch<DockraSettings>('/api/settings')
      .then(setSettings)
      .catch(() => {})
    refreshApps()

    let disposed = false
    let ws: WebSocket | null = null
    const timer = window.setTimeout(() => {
      if (disposed) return
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
      ws = new WebSocket(`${proto}//${window.location.host}/ws/system`)
      ws.onmessage = (evt) => {
        try {
          setSys(JSON.parse(evt.data))
        } catch {
          // ignore invalid json
        }
      }
    }, 60)

    return () => {
      disposed = true
      window.clearTimeout(timer)
      ws?.close()
    }
  }, [])

  const timeStr = useMemo(
    () =>
      now.toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      }),
    [now],
  )

  const dateStr = useMemo(
    () =>
      now.toLocaleDateString('en-US', {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
      }),
    [now],
  )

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
      {/* Top Bar */}
      <header className="h-14 shrink-0 px-6 flex items-center justify-between gap-4 max-w-7xl w-full mx-auto">
        <div className="flex items-center gap-2">
          <SystemSettingsMenu
            settings={settings}
            onSettingsChange={setSettings}
            onWallpaperUpdated={() => setWallpaperRev((r) => r + 1)}
          />
          <AccountMenu
            username={username}
            onUsernameUpdated={onUsernameUpdated}
            onLogout={onLogout}
          />
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <DockraLogo size={32} />
          <div className="leading-tight">
            <div className="text-sm font-semibold text-slate-50">Dockra</div>
            <div className="text-[11px] text-slate-400 font-mono">
              {hostname} · {ip}
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <div className="flex-1 min-h-0 px-6 pb-5 pt-1 flex flex-col md:flex-row gap-6 max-w-7xl w-full mx-auto overflow-hidden">
        {/* Left Sidebar */}
        <aside className="w-full md:w-72 shrink-0 flex flex-col gap-3 overflow-y-auto pr-0.5">
          {/* Clock Card */}
          <div className="rounded-2xl border border-white/15 bg-[#182234]/40 backdrop-blur-[4px] px-4 py-3.5">
            <div className="text-2xl font-bold tracking-tight text-slate-50">
              {timeStr}
            </div>
            <div className="text-[11px] text-slate-300/80 mt-0.5">
              {dateStr}
              {sys
                ? ` · ${formatUptime(sys.uptime_seconds)} · Load ${sys.load_avg_1m.toFixed(2)}`
                : ''}
            </div>
          </div>

          {/* System Status Card */}
          <div className="rounded-2xl border border-white/15 bg-[#182234]/40 backdrop-blur-[4px] px-4 py-3.5">
            <div className="text-xs font-semibold text-slate-100 mb-2.5">
              System Status
            </div>
            <div className="flex items-center justify-around py-0.5">
              <CircularGauge
                percent={sys?.cpu_percent ?? 0}
                color="#10b981"
                label="CPU"
                sublabel={
                  sys?.temp_celsius != null
                    ? `${Math.round(sys.temp_celsius)}°C`
                    : '--°C'
                }
              />
              <CircularGauge
                percent={sys?.ram_percent ?? 0}
                color="#38bdf8"
                label="RAM"
                sublabel={sys ? `${formatGB(sys.ram_used_bytes)} GB` : '-- GB'}
              />
            </div>

            <div className="mt-3 pt-2.5 border-t border-[#334155]/60 flex items-center justify-between text-[11px]">
              <span className="text-slate-300/80">Network</span>
              <div className="flex items-center gap-2.5 font-mono text-slate-100">
                <span className="inline-flex items-center gap-0.5">
                  <ArrowDown className="h-3 w-3 text-slate-400" />
                  {sys ? formatBytesPerSec(sys.net_rx_bytes_sec) : '0 B/s'}
                </span>
                <span className="inline-flex items-center gap-0.5">
                  <ArrowUp className="h-3 w-3 text-slate-400" />
                  {sys ? formatBytesPerSec(sys.net_tx_bytes_sec) : '0 B/s'}
                </span>
              </div>
            </div>
          </div>

          {/* Storage Card */}
          <div className="rounded-2xl border border-white/15 bg-[#182234]/40 backdrop-blur-[4px] px-4 py-3.5">
            <div className="flex items-center justify-between mb-2.5">
              <span className="text-xs font-semibold text-slate-100">
                Storage
              </span>
              <Badge tone={sys?.storage.healthy !== false ? 'success' : 'warning'}>
                {sys?.storage.healthy !== false ? 'Healthy' : 'High'}
              </Badge>
            </div>
            <div className="h-1.5 w-full rounded-full bg-[#0f172a]/70 overflow-hidden">
              <div
                className="h-full rounded-full bg-[#38bdf8] transition-all duration-500"
                style={{ width: `${Math.min(100, sys?.storage.percent ?? 0)}%` }}
              />
            </div>
            <div className="mt-2 flex items-center justify-between text-[11px]">
              <span className="text-slate-300/80">
                {sys?.storage.label ?? 'Root Storage'}
              </span>
              <span className="text-slate-100 font-mono">
                {sys
                  ? `${formatGB(sys.storage.used_bytes)} / ${formatGB(sys.storage.total_bytes)} GB (${Math.round(sys.storage.percent)}%)`
                  : '--'}
              </span>
            </div>
          </div>

          {/* Docker Summary Card */}
          <div className="rounded-2xl border border-white/15 bg-[#182234]/40 backdrop-blur-[4px] px-4 py-3.5 flex items-center justify-between">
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
              onClick={() => setStatsOpen(true)}
              className="inline-flex items-center gap-1 text-xs font-medium text-blue-400 hover:text-blue-300 cursor-pointer"
            >
              Stats
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </aside>

        {/* Right Main Column: Full-Width Search + Apps Grid */}
        <main className="flex-1 min-w-0 min-h-0 flex flex-col">
          {settings.show_search_bar && (
            <div className="relative w-full shrink-0 mb-5">
              <Search className="h-4 w-4 text-slate-300/80 absolute left-4 top-1/2 -translate-y-1/2" />
              <input
                ref={searchRef}
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search..."
                className="h-11 w-full rounded-xl border border-white/15 bg-[#182234]/40 backdrop-blur-[4px] pl-11 pr-14 text-sm text-slate-100 placeholder:text-slate-300/70 focus:border-[#3b82f6] focus:outline-none"
              />
              <kbd className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[11px] text-slate-400 font-mono">
                ⌘K
              </kbd>
            </div>
          )}

          <div className="shrink-0 flex items-center justify-between mb-3.5">
            <h2 className="text-base font-semibold text-slate-100">Apps</h2>
            <button
              type="button"
              title="Add App"
              onClick={() => setAddAppOpen(true)}
              className="h-8 w-8 rounded-lg hover:bg-[#1e293b]/80 flex items-center justify-center text-slate-200 transition-colors cursor-pointer"
            >
              <Plus className="h-4 w-4" />
            </button>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto pr-1">
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4 content-start pb-2">
              {showFilesCard && (
                <div
                  onClick={() => setFilesOpen(true)}
                  className="group relative rounded-2xl border border-white/15 bg-[#1e293b]/35 backdrop-blur-[4px] hover:border-white/25 hover:bg-[#1e293b]/50 p-6 flex flex-col items-center justify-center min-h-[200px] transition-colors cursor-pointer"
                >
                  <FilesAppLogo size={60} className="shadow-lg" />
                  <span className="mt-4 text-sm font-medium text-slate-100">
                    Files
                  </span>
                </div>
              )}

              {filteredApps.map((app) => (
                <div
                  key={app.id}
                  onClick={() => {
                    if (app.url_port) {
                      window.open(`http://${ip}:${app.url_port}`, '_blank', 'noopener')
                    }
                  }}
                  className="group relative rounded-2xl border border-white/15 bg-[#1e293b]/35 backdrop-blur-[4px] hover:border-white/25 hover:bg-[#1e293b]/50 p-6 flex flex-col items-center justify-center min-h-[200px] transition-colors cursor-pointer"
                >
                  <AppCardMenu
                    app={app}
                    hostIp={ip}
                    onActionComplete={refreshApps}
                    onManage={(target) => setManagedApp(target)}
                    onError={(msg) => setToastError(msg)}
                  />

                  <div
                    className="h-14 w-14 rounded-2xl flex items-center justify-center text-white font-bold text-lg shadow-lg"
                    style={{ backgroundColor: app.color }}
                  >
                    {app.initials}
                  </div>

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
              ))}
            </div>
          </div>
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
