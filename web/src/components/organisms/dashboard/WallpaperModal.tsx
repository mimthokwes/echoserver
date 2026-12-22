import { useEffect, useRef, useState, type ChangeEvent } from 'react'
import { ImagePlus, Trash2 } from 'lucide-react'
import { apiFetch, ApiError } from '../../../api/client'
import {
  DEFAULT_WALLPAPERS,
  resolveWallpaperUrl,
  type WallpaperPreset,
} from '../../../constants/wallpapers'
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
  const [selectedPreset, setSelectedPreset] = useState<WallpaperPreset>(
    settings.wallpaper_preset ?? (settings.has_wallpaper ? 'custom' : 'wallpaper1'),
  )
  const [opacity, setOpacity] = useState<number>(settings.wallpaper_opacity)
  const [customRev, setCustomRev] = useState(() => Date.now())
  const [uploading, setUploading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!open) return
    setSelectedPreset(
      settings.wallpaper_preset ?? (settings.has_wallpaper ? 'custom' : 'wallpaper1'),
    )
    setOpacity(settings.wallpaper_opacity)
    setCustomRev(Date.now())
    setError(null)
  }, [open, settings.wallpaper_preset, settings.has_wallpaper, settings.wallpaper_opacity])

  const previewUrl = resolveWallpaperUrl(
    selectedPreset,
    settings.has_wallpaper,
    customRev,
  )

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
      setSelectedPreset('custom')
      setCustomRev((r) => r + 1)
      onWallpaperUpdated()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Upload failed')
    } finally {
      setUploading(false)
      e.target.value = ''
    }
  }

  async function handleDeleteCustom() {
    setError(null)
    try {
      const updated = await apiFetch<EchoServerSettings>('/api/settings/wallpaper', {
        method: 'DELETE',
      })
      onSettingsChange(updated)
      setSelectedPreset('wallpaper1')
      onWallpaperUpdated()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to remove wallpaper')
    }
  }

  async function handleApply() {
    setSaving(true)
    setError(null)
    try {
      const updated = await apiFetch<EchoServerSettings>('/api/settings', {
        method: 'PATCH',
        body: JSON.stringify({
          wallpaper_preset: selectedPreset,
          wallpaper_opacity: opacity,
        }),
      })
      onSettingsChange(updated)
      onWallpaperUpdated()
      onClose()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to save wallpaper')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal open={open} onClose={onClose} maxWidthClass="max-w-lg">
      <div className="p-6">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-base font-semibold text-slate-100">
            Change wallpaper
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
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

        {/* Live preview frame (CasaOS-style) */}
        <div
          className="relative h-48 w-full rounded-2xl border border-[#24324a] bg-[#090d16] overflow-hidden mb-5 shadow-inner"
          style={
            previewUrl
              ? {
                  backgroundImage: `linear-gradient(rgba(9, 13, 22, ${opacity / 100}), rgba(9, 13, 22, ${opacity / 100})), url(${previewUrl})`,
                  backgroundSize: 'cover',
                  backgroundPosition: 'center',
                }
              : undefined
          }
        >
          {/* Miniature mock dashboard card */}
          <div className="absolute top-4 left-4 w-28 rounded-xl border border-white/15 bg-[#111827]/70 backdrop-blur-md p-2.5 flex flex-col gap-1.5">
            <div className="h-1.5 w-14 rounded-full bg-white/60" />
            <div className="h-1.5 w-20 rounded-full bg-white/30" />
            <div className="h-1.5 w-16 rounded-full bg-white/20" />
            <div className="mt-1 h-2.5 w-10 rounded-full bg-[#2563eb]" />
          </div>
          <div className="absolute bottom-4 right-4 flex gap-2">
            <div className="h-10 w-10 rounded-xl border border-white/15 bg-[#111827]/65 backdrop-blur-md" />
            <div className="h-10 w-10 rounded-xl border border-white/15 bg-[#111827]/65 backdrop-blur-md" />
          </div>
        </div>

        {/* Preset & Upload selector row */}
        <div className="grid grid-cols-3 gap-3 mb-5">
          {DEFAULT_WALLPAPERS.map((wp) => {
            const active = selectedPreset === wp.id
            return (
              <button
                key={wp.id}
                type="button"
                onClick={() => setSelectedPreset(wp.id)}
                className={`group relative aspect-[16/10] rounded-xl overflow-hidden border-2 transition-all cursor-pointer ${
                  active
                    ? 'border-[#2563eb] ring-2 ring-[#2563eb]/35'
                    : 'border-[#24324a] hover:border-slate-500'
                }`}
                title={wp.label}
              >
                <img
                  src={wp.url}
                  alt={wp.label}
                  className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-300"
                />
              </button>
            )
          })}

          {settings.has_wallpaper ? (
            <div className="relative aspect-[16/10]">
              <button
                type="button"
                onClick={() => setSelectedPreset('custom')}
                className={`group h-full w-full rounded-xl overflow-hidden border-2 transition-all cursor-pointer ${
                  selectedPreset === 'custom'
                    ? 'border-[#2563eb] ring-2 ring-[#2563eb]/35'
                    : 'border-[#24324a] hover:border-slate-500'
                }`}
                title="Custom wallpaper"
              >
                <img
                  src={`/api/wallpaper?v=${customRev}`}
                  alt="Custom wallpaper"
                  className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-300"
                />
              </button>
              <div className="absolute top-1.5 right-1.5 flex gap-1">
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  title="Replace custom wallpaper"
                  aria-label="Replace custom wallpaper"
                  className="h-6 w-6 rounded-lg bg-[#090d16]/80 hover:bg-[#1e293b] border border-white/15 flex items-center justify-center text-slate-200 cursor-pointer"
                >
                  <ImagePlus className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  onClick={handleDeleteCustom}
                  title="Delete custom wallpaper"
                  aria-label="Delete custom wallpaper"
                  className="h-6 w-6 rounded-lg bg-[#090d16]/80 hover:bg-red-500/80 border border-white/15 flex items-center justify-center text-slate-200 cursor-pointer"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              disabled={uploading}
              onClick={() => fileRef.current?.click()}
              className="aspect-[16/10] rounded-xl border-2 border-dashed border-[#334155] bg-[#151e32]/70 hover:bg-[#1e293b] hover:border-[#2563eb] flex flex-col items-center justify-center gap-1 text-slate-300 transition-colors cursor-pointer disabled:opacity-50"
              title="Upload custom wallpaper"
            >
              <ImagePlus className="h-5 w-5" />
              <span className="text-[11px] font-medium">
                {uploading ? 'Uploading...' : 'Custom'}
              </span>
            </button>
          )}
        </div>

        {/* Overlay darkness slider */}
        <div className="mb-5">
          <div className="flex items-center justify-between text-xs text-slate-400 mb-1.5">
            <span>Overlay Darkness</span>
            <span className="font-mono text-slate-300">{opacity}%</span>
          </div>
          <input
            type="range"
            min={20}
            max={95}
            value={opacity}
            onChange={(e) => setOpacity(Number(e.target.value))}
            className="w-full accent-blue-600 cursor-pointer"
          />
        </div>

        {error && (
          <p className="text-xs text-red-400 mb-3">{error}</p>
        )}

        {/* Footer actions */}
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setSelectedPreset(selectedPreset === 'none' ? 'wallpaper1' : 'none')}
            className="text-xs text-slate-400 hover:text-slate-200 transition-colors cursor-pointer"
          >
            {selectedPreset === 'none' ? 'Use default wallpaper' : 'No wallpaper'}
          </button>

          <div className="flex items-center gap-2">
            <Button variant="secondary" size="sm" onClick={onClose}>
              Cancel
            </Button>
            <Button
              variant="primary"
              size="sm"
              disabled={saving || uploading}
              onClick={handleApply}
            >
              {saving ? 'Applying...' : 'Apply'}
            </Button>
          </div>
        </div>
      </div>
    </Modal>
  )
}
