import { useRef, useState, type ChangeEvent } from 'react'
import { Upload } from 'lucide-react'
import { apiFetch, ApiError } from '../../../api/client'
import type { EchoServerSettings } from '../../SystemSettingsMenu'
import { Button, Modal } from '../../ui'

interface WallpaperModalProps {
  open: boolean
  settings: EchoServerSettings
  onClose: () => void
  onSettingsChange: (next: EchoServerSettings) => void
  onWallpaperUpdated: () => void
}

export function WallpaperModal({
  open,
  settings,
  onClose,
  onSettingsChange,
  onWallpaperUpdated,
}: WallpaperModalProps) {
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  async function patchSettings(patch: Partial<EchoServerSettings>) {
    setError(null)
    try {
      const updated = await apiFetch<EchoServerSettings>('/api/settings', {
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
      const updated = await apiFetch<EchoServerSettings>('/api/settings/wallpaper', {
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
    setError(null)
    try {
      const updated = await apiFetch<EchoServerSettings>('/api/settings/wallpaper', {
        method: 'DELETE',
      })
      onSettingsChange(updated)
      onWallpaperUpdated()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to reset wallpaper')
    }
  }

  return (
    <Modal open={open} onClose={onClose} maxWidthClass="max-w-md">
      <div className="p-6">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-base font-semibold text-slate-100">
            Dashboard Wallpaper
          </h3>
          <button
            type="button"
            onClick={onClose}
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
            <Button variant="secondary" size="sm" onClick={onClose}>
              Done
            </Button>
          </div>
        </div>
      </div>
    </Modal>
  )
}
