import {
  Suspense,
  lazy,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent,
} from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Image as ImageIcon } from 'lucide-react'
import { apiFetch } from '../api/client'
import type { EchoServerSettings } from '../components/SystemSettingsMenu'
import type { UpdateCheckResult } from '../components/UpdateModal'
import { SearchBar } from '../components/molecules/SearchBar'
import { AppsGrid } from '../components/organisms/dashboard/AppsGrid'
import { DashboardSidebar } from '../components/organisms/dashboard/DashboardSidebar'
import { DashboardTopBar } from '../components/organisms/dashboard/DashboardTopBar'
import {
  MobileBottomNav,
  type MobileTab,
} from '../components/organisms/dashboard/MobileBottomNav'
import { MobileSystemView } from '../components/organisms/dashboard/MobileSystemView'
import { MobileSettingsView } from '../components/organisms/dashboard/MobileSettingsView'
import { resolveWallpaperUrl } from '../constants/wallpapers'
import { useApps } from '../hooks/useApps'
import type { AppSummary } from '../types/app'

const AddAppModal = lazy(() =>
  import('../components/AddAppModal').then((m) => ({ default: m.AddAppModal })),
)
const AppUpdateModal = lazy(() =>
  import('../components/AppUpdateModal').then((m) => ({
    default: m.AppUpdateModal,
  })),
)
const DockerLiveStatsModal = lazy(() =>
  import('../components/DockerLiveStatsModal').then((m) => ({
    default: m.DockerLiveStatsModal,
  })),
)
const FilesManagerModal = lazy(() =>
  import('../components/FilesManagerModal').then((m) => ({
    default: m.FilesManagerModal,
  })),
)
const ManageAppModal = lazy(() =>
  import('../components/ManageAppModal').then((m) => ({
    default: m.ManageAppModal,
  })),
)
const UpdateModal = lazy(() =>
  import('../components/UpdateModal').then((m) => ({ default: m.UpdateModal })),
)
const WallpaperModal = lazy(() =>
  import('../components/organisms/dashboard/WallpaperModal').then((m) => ({
    default: m.WallpaperModal,
  })),
)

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
  const queryClient = useQueryClient()
  const { appsData, refreshApps } = useApps()
  const defaultSettings: EchoServerSettings = {
    show_search_bar: true,
    webui_port: 7000,
    has_wallpaper: false,
    wallpaper_preset: 'wallpaper0',
    wallpaper_opacity: 72,
    card_blur: 4,
    automount_usb: true,
    version: '0.2.3',
  }
  const { data: settings = defaultSettings } = useQuery({
    queryKey: ['settings'],
    queryFn: () => apiFetch<EchoServerSettings>('/api/settings'),
    staleTime: 30_000,
  })
  const setSettings = useCallback(
    (next: EchoServerSettings) => {
      queryClient.setQueryData(['settings'], next)
    },
    [queryClient],
  )
  const [wallpaperRev, setWallpaperRev] = useState(() => Date.now())
  const [search, setSearch] = useState('')
  const [managedApp, setManagedApp] = useState<AppSummary | null>(null)
  const [updateCheckApp, setUpdateCheckApp] = useState<AppSummary | null>(null)
  const [addAppOpen, setAddAppOpen] = useState(false)
  const [statsOpen, setStatsOpen] = useState(false)
  const [filesOpen, setFilesOpen] = useState(false)
  const [wallpaperModalOpen, setWallpaperModalOpen] = useState(false)
  const [bgMenu, setBgMenu] = useState<{ x: number; y: number } | null>(null)
  const [toastError, setToastError] = useState<string | null>(null)
  const [toastNotice, setToastNotice] = useState<string | null>(null)
  const [updateInfo, setUpdateInfo] = useState<UpdateCheckResult | null>(null)

  useEffect(() => {
    if (!toastNotice) return
    const timer = window.setTimeout(() => setToastNotice(null), 4000)
    return () => window.clearTimeout(timer)
  }, [toastNotice])
  const [mobileTab, setMobileTab] = useState<MobileTab>('apps')
  const searchRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    document.documentElement.style.setProperty(
      '--card-blur',
      `${settings.card_blur ?? 4}px`,
    )
  }, [settings.card_blur])

  useEffect(() => {
    const ONE_DAY_MS = 24 * 60 * 60 * 1000
    const lastCheck = Number(localStorage.getItem('echoserver_last_update_check') ?? '0')
    if (Date.now() - lastCheck >= ONE_DAY_MS) {
      localStorage.setItem('echoserver_last_update_check', String(Date.now()))
      apiFetch<UpdateCheckResult>('/api/system/check-update', { method: 'POST' })
        .then((res) => {
          if (!res.up_to_date) setUpdateInfo(res)
        })
        .catch(() => {})
    }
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

  const wallpaperUrl = resolveWallpaperUrl(
    settings.wallpaper_preset,
    settings.has_wallpaper,
    wallpaperRev,
  )

  const bgStyle = wallpaperUrl
    ? {
        backgroundImage: `linear-gradient(rgba(9, 13, 22, ${settings.wallpaper_opacity / 100}), rgba(9, 13, 22, ${settings.wallpaper_opacity / 100})), url(${wallpaperUrl})`,
        backgroundSize: 'cover',
        backgroundPosition: 'center',
        backgroundAttachment: 'fixed',
      }
    : undefined

  useEffect(() => {
    if (!bgMenu) return
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setBgMenu(null)
    }
    window.addEventListener('keydown', onEsc)
    return () => window.removeEventListener('keydown', onEsc)
  }, [bgMenu])

  function handleEmptyContextMenu(e: MouseEvent<HTMLDivElement>) {
    if (
      managedApp ||
      addAppOpen ||
      statsOpen ||
      filesOpen ||
      wallpaperModalOpen
    ) {
      return
    }
    const el = e.target as HTMLElement
    if (
      el.closest(
        '[data-surface="interactive"], button, a, input, select, textarea, [role="dialog"]',
      )
    ) {
      setBgMenu(null)
      return
    }
    e.preventDefault()
    setBgMenu({
      x: Math.min(e.clientX, Math.max(12, window.innerWidth - 190)),
      y: Math.min(e.clientY, Math.max(12, window.innerHeight - 64)),
    })
  }

  return (
    <div
      style={bgStyle}
      onClick={() => bgMenu && setBgMenu(null)}
      onContextMenu={handleEmptyContextMenu}
      className="h-dvh overflow-hidden overscroll-none bg-[#090d16] text-slate-100 flex flex-col"
    >
      <DashboardTopBar
        hostname={hostname}
        ip={ip}
        username={username}
        settings={settings}
        onSettingsChange={setSettings}
        onWallpaperUpdated={() => setWallpaperRev(Date.now())}
        onUsernameUpdated={onUsernameUpdated}
        onLogout={onLogout}
        onUpdateAvailable={setUpdateInfo}
      />

      <div className="flex-1 min-h-0 px-4 md:px-6 pb-[calc(7.5rem+env(safe-area-inset-bottom))] md:pb-5 pt-2 md:pt-1 flex flex-col md:flex-row gap-6 max-w-7xl w-full mx-auto overflow-y-auto overscroll-contain md:overflow-hidden">
        <div className="hidden md:flex md:shrink-0">
          <DashboardSidebar
            appsData={appsData}
            onOpenStats={() => setStatsOpen(true)}
          />
        </div>

        <main
          className={`flex-1 min-w-0 min-h-0 flex-col ${
            mobileTab === 'apps' ? 'flex' : 'hidden md:flex'
          }`}
        >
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
            onCheckUpdateApp={setUpdateCheckApp}
            onError={setToastError}
            onNotice={setToastNotice}
          />

          {toastNotice && !toastError && (
            <div className="fixed bottom-5 right-5 z-50 rounded-xl border border-emerald-500/30 bg-[#111827] px-4 py-2.5 text-xs text-emerald-300 shadow-2xl flex items-center gap-3">
              <span>{toastNotice}</span>
              <button
                type="button"
                onClick={() => setToastNotice(null)}
                className="text-slate-400 hover:text-slate-200 cursor-pointer"
              >
                ×
              </button>
            </div>
          )}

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

        {mobileTab === 'system' && (
          <MobileSystemView
            hostname={hostname}
            appsData={appsData}
            onOpenStats={() => setStatsOpen(true)}
            onRefresh={refreshApps}
          />
        )}

        {mobileTab === 'settings' && (
          <MobileSettingsView
            username={username}
            settings={settings}
            onSettingsChange={setSettings}
            onOpenWallpaper={() => setWallpaperModalOpen(true)}
            onUsernameUpdated={onUsernameUpdated}
            onLogout={onLogout}
            onError={setToastError}
            onUpdateAvailable={setUpdateInfo}
          />
        )}
      </div>

      <Suspense fallback={null}>
        {managedApp && (
          <ManageAppModal
            app={managedApp}
            hostIp={ip}
            onClose={() => setManagedApp(null)}
            onSaved={refreshApps}
          />
        )}
        {updateCheckApp && (
          <AppUpdateModal
            app={updateCheckApp}
            onClose={() => setUpdateCheckApp(null)}
            onUpdated={(msg) => {
              refreshApps()
              if (msg) setToastNotice(msg)
            }}
          />
        )}
        {addAppOpen && (
          <AddAppModal
            open={addAppOpen}
            onClose={() => setAddAppOpen(false)}
            onCreated={refreshApps}
          />
        )}
        {statsOpen && (
          <DockerLiveStatsModal
            open={statsOpen}
            onClose={() => setStatsOpen(false)}
          />
        )}
        {filesOpen && (
          <FilesManagerModal
            open={filesOpen}
            onClose={() => setFilesOpen(false)}
          />
        )}
        {wallpaperModalOpen && (
          <WallpaperModal
            open={wallpaperModalOpen}
            settings={settings}
            onClose={() => setWallpaperModalOpen(false)}
            onSettingsChange={setSettings}
            onWallpaperUpdated={() => setWallpaperRev(Date.now())}
          />
        )}
        {updateInfo && (
          <UpdateModal info={updateInfo} onClose={() => setUpdateInfo(null)} />
        )}
      </Suspense>

      {bgMenu && (
        <div
          data-surface="interactive"
          style={{ left: bgMenu.x, top: bgMenu.y }}
          className="fixed z-40 w-44 rounded-xl border border-[#24324a] bg-[#111827]/95 backdrop-blur-md py-1.5 shadow-2xl text-xs"
        >
          <button
            type="button"
            onClick={() => {
              setBgMenu(null)
              setWallpaperModalOpen(true)
            }}
            className="w-full px-3.5 py-2 text-left text-slate-200 hover:bg-[#151e32] flex items-center gap-2.5 cursor-pointer"
          >
            <ImageIcon className="h-3.5 w-3.5 text-blue-400" />
            Change Wallpaper
          </button>
        </div>
      )}
      <MobileBottomNav activeTab={mobileTab} onSelectTab={setMobileTab} />
    </div>
  )
}
