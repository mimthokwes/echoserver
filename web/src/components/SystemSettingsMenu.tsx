import { useRef, useState, type ChangeEvent } from 'react'
import { Check, Power, RotateCw, Settings, Upload } from 'lucide-react'
import { apiFetch, ApiError } from '../api/client'
import { Button, Modal, Popover, ToggleSwitch } from './ui'

export interface DockraSettings {
  show_search_bar: boolean
  webui_port: number
  has_wallpaper: boolean
  wallpaper_opacity: number
  automount_usb: boolean
  version: string
}

interface SystemSettingsMenuProps {
  settings: DockraSettings
  onSettingsChange: (next: DockraSettings) => void
  onWallpaperUpdated: () => void
}

export function SystemSettingsMenu({
  settings,
  onSettingsChange,
  onWallpaperUpdated,
}: SystemSettingsMenuProps) {
  const [open, setOpen] = useState(false)
  const [wallpaperModal, setWallpaperModal] = useState(false)
  const [portDraft, setPortDraft] = useState(String(settings.webui_port))
  const [confirmPower, setConfirmPower] = useState<'restart' | 'shutdown' | null>(
    null,
  )
  const [updateMsg, setUpdateMsg] = useState('Up to date')
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  async function patchSettings(patch: Partial<DockraSettings>) {
    try {
      const updated = await apiFetch<DockraSettings>('/api/settings', {
        method: 'PATCH',
        body: JSON.stringify(patch),
      })
      onSettingsChange(updated)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to save settings')
    }
  }

  async function handleWallpaperFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    setUploading(true)
    setError(null)
    try {
      const form = new FormData()
      form.append('file', file)
      const updated = await apiFetch<DockraSettings>('/api/settings/wallpaper', {
        method: 'POST',
        body: form,
      })
      onSettingsChange(updated)
      onWallpaperUpdated()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Upload failed')
    } finally {
      setUploading(false)
      e.target.value = ''
    }
  }

  async function handleResetWallpaper() {
    const updated = await apiFetch<DockraSettings>('/api/settings/wallpaper', {
      method: 'DELETE',
    })
    onSettingsChange(updated)
    onWallpaperUpdated()
  }

  async function handleCheckUpdate() {
    setUpdateMsg('Checking...')
    try {
      const res = await apiFetch<{ up_to_date: boolean; latest_version: string }>(
        '/api/system/check-update',
        { method: 'POST' },
      )
      setUpdateMsg(res.up_to_date ? 'Up to date' : `v${res.latest_version} ready`)
    } catch {
      setUpdateMsg('Check failed')
    }
  }

  async function handlePower(action: 'restart' | 'shutdown') {
    await apiFetch('/api/system/power', {
      method: 'POST',
      body: JSON.stringify({ action }),
    })
    setConfirmPower(null)
    setOpen(false)
  }

  return (
    <>
      <Popover
        open={open}
        onClose={() => {
          setOpen(false)
          setConfirmPower(null)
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
              Dockra v{settings.version}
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
                onClick={() => setConfirmPower('restart')}
                className="h-10 flex items-center justify-center gap-1.5 text-slate-300 hover:bg-[#151e32] cursor-pointer"
              >
                <RotateCw className="h-3.5 w-3.5" />
                Restart
              </button>
              <button
                type="button"
                onClick={() => setConfirmPower('shutdown')}
                className="h-10 flex items-center justify-center gap-1.5 text-red-400 hover:bg-red-500/10 cursor-pointer"
              >
                <Power className="h-3.5 w-3.5" />
                Shutdown
              </button>
            </div>
          ) : (
            <div className="border-t border-[#1e293b] bg-red-500/10 px-4 py-2.5 flex items-center justify-between text-xs">
              <span className="text-red-300">
                Confirm {confirmPower}?
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handlePower(confirmPower)}
                  className="px-2.5 py-1 rounded bg-red-500/25 text-red-200 hover:bg-red-500/35 cursor-pointer"
                >
                  Yes
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmPower(null)}
                  className="px-2 py-1 text-slate-400 hover:text-slate-200 cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </div>
      </Popover>

      <Modal
        open={wallpaperModal}
        onClose={() => setWallpaperModal(false)}
        maxWidthClass="max-w-md"
      >
        <div className="p-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-base font-semibold text-slate-100">
              Dashboard Wallpaper
            </h3>
            <button
              type="button"
              onClick={() => setWallpaperModal(false)}
              className="text-slate-400 hover:text-slate-200 text-lg leading-none cursor-pointer"
            >
              ×
            </button>
          </div>

          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            onChange={handleWallpaperFile}
            className="hidden"
          />

          <div className="flex flex-col gap-4">
            <div className="rounded-xl border border-dashed border-[#24324a] bg-[#0b1120] p-5 text-center">
              {settings.has_wallpaper && (
                <img
                  src={`/api/wallpaper?t=${Date.now()}`}
                  alt="Current wallpaper"
                  className="h-28 w-full object-cover rounded-lg mb-3 border border-[#24324a]"
                />
              )}
              <p className="text-xs text-slate-400 mb-3">
                Upload custom background image (PNG, JPG, WebP, max 15 MB)
              </p>
              <Button
                variant="primary"
                size="sm"
                disabled={uploading}
                onClick={() => fileRef.current?.click()}
              >
                <Upload className="h-3.5 w-3.5" />
                {uploading ? 'Uploading...' : 'Choose Image'}
              </Button>
            </div>

            {error && (
              <p className="text-xs text-red-400 bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2">
                {error}
              </p>
            )}

            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between text-xs text-slate-300">
                <span>Dark Overlay Opacity</span>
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
                  patchSettings({ wallpaper_opacity: Number(e.target.value) })
                }
                className="w-full accent-[#2563eb] cursor-pointer"
              />
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-[#1e293b]">
              <Button
                variant="danger"
                size="sm"
                disabled={!settings.has_wallpaper}
                onClick={handleResetWallpaper}
              >
                Reset Default
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setWallpaperModal(false)}
              >
                Done
              </Button>
            </div>
          </div>
        </div>
      </Modal>
    </>
  )
}
