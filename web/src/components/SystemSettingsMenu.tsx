import { Suspense, lazy, useState, type FormEvent } from 'react'
import { Check, Power, RotateCw, Settings } from 'lucide-react'
import { apiFetch, ApiError } from '../api/client'
import type { WallpaperPreset } from '../constants/wallpapers'
import { Popover, ToggleSwitch } from './ui'

import type { UpdateCheckResult } from './UpdateModal'

const WallpaperModal = lazy(() =>
  import('./organisms/dashboard/WallpaperModal').then((m) => ({
    default: m.WallpaperModal,
  })),
)

export interface EchoServerSettings {
  show_search_bar: boolean
  webui_port: number
  has_wallpaper: boolean
  wallpaper_preset: WallpaperPreset
  wallpaper_opacity: number
  card_blur: number
  automount_usb: boolean
  version: string
}

export type DockraSettings = EchoServerSettings

interface SystemSettingsMenuProps {
  settings: EchoServerSettings
  onSettingsChange: (next: EchoServerSettings) => void
  onWallpaperUpdated: () => void
  onUpdateAvailable?: (info: UpdateCheckResult) => void
}

export function SystemSettingsMenu({
  settings,
  onSettingsChange,
  onWallpaperUpdated,
  onUpdateAvailable,
}: SystemSettingsMenuProps) {
  const [open, setOpen] = useState(false)
  const [wallpaperModal, setWallpaperModal] = useState(false)
  const [portDraft, setPortDraft] = useState(String(settings.webui_port))
  const [confirmPower, setConfirmPower] = useState<'restart' | 'shutdown' | null>(
    null,
  )
  const [powerPassword, setPowerPassword] = useState('')
  const [powerError, setPowerError] = useState<string | null>(null)
  const [powerSubmitting, setPowerSubmitting] = useState(false)
  const [updateMsg, setUpdateMsg] = useState('Up to date')
  const [error, setError] = useState<string | null>(null)

  async function patchSettings(patch: Partial<EchoServerSettings>) {
    try {
      const updated = await apiFetch<EchoServerSettings>('/api/settings', {
        method: 'PATCH',
        body: JSON.stringify(patch),
      })
      onSettingsChange({ ...settings, ...patch, ...updated })
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to save settings')
    }
  }

  async function handleCheckUpdate() {
    setUpdateMsg('Checking...')
    try {
      const res = await apiFetch<UpdateCheckResult>('/api/system/check-update', {
        method: 'POST',
      })
      setUpdateMsg(res.up_to_date ? 'Up to date' : `v${res.latest_version} ready`)
      if (!res.up_to_date) {
        setOpen(false)
        onUpdateAvailable?.(res)
      }
    } catch {
      setUpdateMsg('Check failed')
    }
  }

  async function handlePower(e: FormEvent, action: 'restart' | 'shutdown') {
    e.preventDefault()
    if (!powerPassword) {
      setPowerError('Password is required')
      return
    }
    setPowerError(null)
    setPowerSubmitting(true)
    try {
      await apiFetch('/api/system/power', {
        method: 'POST',
        body: JSON.stringify({ action, password: powerPassword }),
      })
      setPowerPassword('')
      setConfirmPower(null)
      setOpen(false)
    } catch (err) {
      setPowerError(
        err instanceof ApiError ? err.message : `Failed to ${action}`,
      )
    } finally {
      setPowerSubmitting(false)
    }
  }

  return (
    <>
      <Popover
        open={open}
        onClose={() => {
          setOpen(false)
          setConfirmPower(null)
          setPowerPassword('')
          setPowerError(null)
        }}
        align="left"
        widthClass="w-80"
        anchor={
          <button
            type="button"
            title="Settings"
            onClick={() => {
              setPortDraft(String(settings.webui_port))
              setOpen((v) => !v)
            }}
            className="h-9 w-9 rounded-lg border border-[#24324a] bg-[#111827] hover:bg-[#151e32] flex items-center justify-center text-slate-300 transition-colors cursor-pointer"
          >
            <Settings className="h-4 w-4" />
          </button>
        }
      >
        <div className="overflow-hidden rounded-2xl">
          <div className="px-5 pt-4 pb-3 flex items-center justify-between">
            <span className="text-sm font-semibold text-slate-100">Settings</span>
            <span className="text-[11px] text-slate-500 font-mono">
              EchoServer v{settings.version}
            </span>
          </div>

          <div className="px-5 pb-4 flex flex-col gap-3.5 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-slate-300">Show search bar</span>
              <ToggleSwitch
                ariaLabel="Show search bar"
                checked={settings.show_search_bar}
                onChange={(v) => patchSettings({ show_search_bar: v })}
              />
            </div>

            <div className="flex items-center justify-between">
              <span className="text-slate-300">WebUI Port</span>
              <input
                type="number"
                value={portDraft}
                onChange={(e) => setPortDraft(e.target.value)}
                onBlur={() => {
                  const p = Number(portDraft)
                  if (p >= 80 && p <= 65535 && p !== settings.webui_port) {
                    patchSettings({ webui_port: p })
                  }
                }}
                className="w-16 h-7 rounded-lg border border-[#24324a] bg-[#0b1120] px-2 text-center text-xs text-slate-200 font-mono focus:border-[#2563eb] focus:outline-none"
              />
            </div>

            <div className="flex items-center justify-between">
              <span className="text-slate-300">Wallpaper</span>
              <button
                type="button"
                onClick={() => {
                  setOpen(false)
                  setWallpaperModal(true)
                }}
                className="h-7 px-3 rounded-lg border border-[#24324a] bg-[#0b1120] hover:bg-[#151e32] text-slate-200 cursor-pointer"
              >
                Change
              </button>
            </div>

            <div>
              <div className="flex items-center justify-between text-slate-300 mb-1.5">
                <span>Overlay Darkness</span>
                <span className="font-mono text-slate-400">
                  {settings.wallpaper_opacity}%
                </span>
              </div>
              <input
                type="range"
                min={20}
                max={95}
                value={settings.wallpaper_opacity}
                onChange={(e) =>
                  onSettingsChange({
                    ...settings,
                    wallpaper_opacity: Number(e.target.value),
                  })
                }
                onPointerUp={(e) =>
                  patchSettings({
                    wallpaper_opacity: Number(e.currentTarget.value),
                  })
                }
                onKeyUp={(e) =>
                  patchSettings({
                    wallpaper_opacity: Number(e.currentTarget.value),
                  })
                }
                className="w-full accent-blue-600 cursor-pointer"
              />
            </div>

            <div>
              <div className="flex items-center justify-between text-slate-300 mb-1.5">
                <span>Card Blur</span>
                <span className="font-mono text-slate-400">
                  {settings.card_blur ?? 4}px
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={24}
                value={settings.card_blur ?? 4}
                onChange={(e) =>
                  onSettingsChange({
                    ...settings,
                    card_blur: Number(e.target.value),
                  })
                }
                onPointerUp={(e) =>
                  patchSettings({
                    card_blur: Number(e.currentTarget.value),
                  })
                }
                onKeyUp={(e) =>
                  patchSettings({
                    card_blur: Number(e.currentTarget.value),
                  })
                }
                className="w-full accent-blue-600 cursor-pointer"
              />
            </div>

            <div className="flex items-center justify-between">
              <span className="text-slate-300">Automount USB drive</span>
              <ToggleSwitch
                ariaLabel="Automount USB drive"
                checked={settings.automount_usb}
                onChange={(v) => patchSettings({ automount_usb: v })}
              />
            </div>

            <div className="flex items-center justify-between">
              <span className="text-slate-300">Check for updates</span>
              <button
                type="button"
                onClick={handleCheckUpdate}
                className="inline-flex items-center gap-1 text-emerald-400 hover:text-emerald-300 cursor-pointer"
              >
                {updateMsg}
                <Check className="h-3.5 w-3.5" />
              </button>
            </div>

            {error && <p className="text-[11px] text-red-400">{error}</p>}
          </div>

          {!confirmPower ? (
            <div className="border-t border-[#1e293b] grid grid-cols-2 divide-x divide-[#1e293b] text-xs">
              <button
                type="button"
                onClick={() => {
                  setPowerPassword('')
                  setPowerError(null)
                  setConfirmPower('restart')
                }}
                className="h-10 flex items-center justify-center gap-1.5 text-slate-300 hover:bg-[#151e32] cursor-pointer"
              >
                <RotateCw className="h-3.5 w-3.5" />
                Restart
              </button>
              <button
                type="button"
                onClick={() => {
                  setPowerPassword('')
                  setPowerError(null)
                  setConfirmPower('shutdown')
                }}
                className="h-10 flex items-center justify-center gap-1.5 text-red-400 hover:bg-red-500/10 cursor-pointer"
              >
                <Power className="h-3.5 w-3.5" />
                Shutdown
              </button>
            </div>
          ) : (
            <form
              onSubmit={(e) => handlePower(e, confirmPower)}
              className="border-t border-[#1e293b] bg-red-500/10 px-4 py-3 flex flex-col gap-2 text-xs"
            >
              <span className="text-red-300 font-medium">
                Enter password to {confirmPower}:
              </span>
              <input
                type="password"
                value={powerPassword}
                onChange={(e) => setPowerPassword(e.target.value)}
                placeholder="Password"
                autoFocus
                className="h-8 w-full rounded-lg border border-red-500/30 bg-[#090d16] px-2.5 text-xs text-slate-100 placeholder:text-slate-500 focus:border-red-400 focus:outline-none"
              />
              {powerError && (
                <span className="text-[11px] text-red-400">{powerError}</span>
              )}
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setConfirmPower(null)
                    setPowerPassword('')
                    setPowerError(null)
                  }}
                  className="px-2 py-1 text-slate-400 hover:text-slate-200 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={powerSubmitting || !powerPassword}
                  className="px-2.5 py-1 rounded bg-red-500/30 text-red-100 hover:bg-red-500/45 disabled:opacity-50 cursor-pointer"
                >
                  {powerSubmitting ? 'Verifying...' : 'Confirm'}
                </button>
              </div>
            </form>
          )}
        </div>
      </Popover>

      {wallpaperModal && (
        <Suspense fallback={null}>
          <WallpaperModal
            open={wallpaperModal}
            settings={settings}
            onClose={() => setWallpaperModal(false)}
            onSettingsChange={onSettingsChange}
            onWallpaperUpdated={onWallpaperUpdated}
          />
        </Suspense>
      )}
    </>
  )
}
