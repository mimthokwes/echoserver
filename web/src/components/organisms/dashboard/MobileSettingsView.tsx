import { useEffect, useState, type FormEvent } from 'react'
import {
  ChevronRight,
  Download,
  HardDrive,
  Hash,
  Image as ImageIcon,
  Info,
  LogOut,
  Power,
  RefreshCw,
  RotateCw,
  Search,
} from 'lucide-react'
import { apiFetch, ApiError } from '../../../api/client'
import type { EchoServerSettings } from '../../SystemSettingsMenu'
import type { UpdateCheckResult } from '../../UpdateModal'
import { ToggleSwitch } from '../../ui'

interface MobileSettingsViewProps {
  username: string
  settings: EchoServerSettings
  onSettingsChange: (next: EchoServerSettings) => void
  onOpenWallpaper: () => void
  onUsernameUpdated: (nextUsername: string) => void
  onLogout: () => void
  onError: (msg: string) => void
  onUpdateAvailable?: (info: UpdateCheckResult) => void
}

export function MobileSettingsView({
  username,
  settings,
  onSettingsChange,
  onOpenWallpaper,
  onUsernameUpdated,
  onLogout,
  onError,
  onUpdateAvailable,
}: MobileSettingsViewProps) {
  const [editingPort, setEditingPort] = useState(false)
  const [portDraft, setPortDraft] = useState(String(settings.webui_port))
  const [checkingUpdate, setCheckingUpdate] = useState(false)
  const [updateMsg, setUpdateMsg] = useState<string | null>(null)
  const [powerConfirm, setPowerConfirm] = useState<'reboot' | 'shutdown' | null>(null)
  const [powerPassword, setPowerPassword] = useState('')
  const [powerError, setPowerError] = useState<string | null>(null)
  const [powerSubmitting, setPowerSubmitting] = useState(false)
  const [confirmLogout, setConfirmLogout] = useState(false)
  const [accountOpen, setAccountOpen] = useState(false)
  const [newUsername, setNewUsername] = useState(username)
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [savingAccount, setSavingAccount] = useState(false)
  const [installPrompt, setInstallPrompt] = useState<{
    prompt: () => Promise<void>
  } | null>(null)

  useEffect(() => {
    const onBeforeInstall = (e: Event) => {
      e.preventDefault()
      setInstallPrompt(e as unknown as { prompt: () => Promise<void> })
    }
    window.addEventListener('beforeinstallprompt', onBeforeInstall)
    return () => window.removeEventListener('beforeinstallprompt', onBeforeInstall)
  }, [])

  async function patchSettings(patch: Partial<EchoServerSettings>) {
    try {
      const updated = await apiFetch<EchoServerSettings>('/api/settings', {
        method: 'PATCH',
        body: JSON.stringify(patch),
      })
      onSettingsChange({ ...settings, ...patch, ...updated })
    } catch (err) {
      onError(err instanceof ApiError ? err.message : 'Failed to update settings')
    }
  }

  async function handleSavePort() {
    const parsed = Number(portDraft)
    if (!Number.isInteger(parsed) || parsed < 1 || parsed > 65535) {
      onError('Port must be between 1 and 65535')
      return
    }
    await patchSettings({ webui_port: parsed })
    setEditingPort(false)
  }

  async function handleCheckUpdate() {
    setCheckingUpdate(true)
    setUpdateMsg(null)
    try {
      const res = await apiFetch<UpdateCheckResult>('/api/system/check-update', {
        method: 'POST',
      })
      setUpdateMsg(res.up_to_date ? 'Up to date' : `v${res.latest_version} ready`)
      if (!res.up_to_date) {
        onUpdateAvailable?.(res)
      }
    } catch {
      setUpdateMsg('Check failed')
    } finally {
      setCheckingUpdate(false)
    }
  }

  async function handlePower(e: FormEvent, action: 'reboot' | 'shutdown') {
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
        body: JSON.stringify({
          action: action === 'reboot' ? 'restart' : 'shutdown',
          password: powerPassword,
        }),
      })
      setPowerPassword('')
      setPowerConfirm(null)
    } catch (err) {
      setPowerError(err instanceof ApiError ? err.message : `Failed to ${action}`)
    } finally {
      setPowerSubmitting(false)
    }
  }

  async function handleLogout() {
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' })
    } finally {
      onLogout()
    }
  }

  async function handleSaveAccount() {
    setSavingAccount(true)
    try {
      if (newUsername.trim() && newUsername.trim() !== username) {
        const res = await apiFetch<{ username: string }>('/api/auth/username', {
          method: 'PATCH',
          body: JSON.stringify({ username: newUsername.trim() }),
        })
        onUsernameUpdated(res.username)
      }
      if (currentPassword && newPassword) {
        await apiFetch('/api/auth/password', {
          method: 'PATCH',
          body: JSON.stringify({
            current_password: currentPassword,
            new_password: newPassword,
          }),
        })
        setCurrentPassword('')
        setNewPassword('')
      }
      setAccountOpen(false)
    } catch (err) {
      onError(err instanceof ApiError ? err.message : 'Failed to update account')
    } finally {
      setSavingAccount(false)
    }
  }

  return (
    <div className="md:hidden flex flex-col gap-3 pb-[calc(9rem+env(safe-area-inset-bottom))] shrink-0">
      {/* Account Profile Card */}
      <button
        type="button"
        onClick={() => setAccountOpen((v) => !v)}
        className="w-full min-h-[68px] rounded-2xl border border-[#24324a] bg-[#151e32] px-3.5 py-3 flex items-center justify-between gap-3 text-left cursor-pointer"
      >
        <div className="flex items-center gap-3 min-w-0">
          <div className="h-11 w-11 shrink-0 rounded-full bg-[#2563eb] text-white text-base font-bold flex items-center justify-center uppercase">
            {username.slice(0, 1) || 'M'}
          </div>
          <div className="min-w-0">
            <div className="text-[15px] font-semibold text-slate-50 truncate">
              {username}
            </div>
            <div className="text-xs text-slate-400">Username &amp; Password</div>
          </div>
        </div>
        <ChevronRight className="h-4 w-4 text-slate-400 shrink-0" />
      </button>

      {accountOpen && (
        <div className="rounded-2xl border border-[#24324a] bg-[#151e32] p-4 flex flex-col gap-3">
          <div className="text-xs font-semibold text-slate-200">
            Edit Account
          </div>
          <input
            type="text"
            value={newUsername}
            onChange={(e) => setNewUsername(e.target.value)}
            placeholder="Username"
            className="h-11 rounded-xl border border-[#24324a] bg-[#090d16] px-3 text-sm text-slate-100 focus:border-[#2563eb] focus:outline-none"
          />
          <input
            type="password"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            placeholder="Current password (optional)"
            className="h-11 rounded-xl border border-[#24324a] bg-[#090d16] px-3 text-sm text-slate-100 focus:border-[#2563eb] focus:outline-none"
          />
          <input
            type="password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder="New password (optional)"
            className="h-11 rounded-xl border border-[#24324a] bg-[#090d16] px-3 text-sm text-slate-100 focus:border-[#2563eb] focus:outline-none"
          />
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={savingAccount}
              onClick={handleSaveAccount}
              className="flex-1 h-11 rounded-xl bg-[#2563eb] text-xs font-semibold text-white cursor-pointer disabled:opacity-50"
            >
              {savingAccount ? 'Saving...' : 'Save Changes'}
            </button>
            <button
              type="button"
              onClick={() => setAccountOpen(false)}
              className="h-11 px-4 rounded-xl border border-[#24324a] text-xs text-slate-300 cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Grouped Card — Preferences */}
      <div className="rounded-2xl border border-[#24324a] bg-[#151e32] divide-y divide-[#24324a] overflow-hidden">
        <div className="min-h-[48px] px-3.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 text-sm text-slate-100">
            <Search className="h-4 w-4 text-slate-400" aria-hidden="true" />
            <span>Show search bar</span>
          </div>
          <ToggleSwitch
            checked={settings.show_search_bar}
            onChange={(v) => patchSettings({ show_search_bar: v })}
          />
        </div>

        <div className="min-h-[48px] px-3.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 text-sm text-slate-100">
            <Hash className="h-4 w-4 text-slate-400" aria-hidden="true" />
            <span>WebUI Port</span>
          </div>
          {!editingPort ? (
            <button
              type="button"
              onClick={() => {
                setPortDraft(String(settings.webui_port))
                setEditingPort(true)
              }}
              className="h-11 inline-flex items-center gap-1 font-mono text-xs text-slate-300 cursor-pointer"
            >
              <span>{settings.webui_port}</span>
              <ChevronRight className="h-4 w-4 text-slate-400" />
            </button>
          ) : (
            <div className="flex items-center gap-1.5 py-1.5">
              <input
                type="number"
                value={portDraft}
                onChange={(e) => setPortDraft(e.target.value)}
                className="h-9 w-20 rounded-lg border border-[#24324a] bg-[#090d16] px-2 text-xs font-mono text-slate-100"
              />
              <button
                type="button"
                onClick={handleSavePort}
                className="h-9 px-2.5 rounded-lg bg-[#2563eb] text-xs font-semibold text-white cursor-pointer"
              >
                Save
              </button>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={onOpenWallpaper}
          className="w-full min-h-[48px] px-3.5 flex items-center justify-between gap-3 text-left cursor-pointer"
        >
          <div className="flex items-center gap-3 text-sm text-slate-100">
            <ImageIcon className="h-4 w-4 text-slate-400" aria-hidden="true" />
            <span>Wallpaper</span>
          </div>
          <div className="inline-flex items-center gap-1 text-xs text-slate-400">
            <span>
              {settings.wallpaper_preset === 'custom'
                ? 'Custom'
                : settings.wallpaper_preset === 'none'
                  ? 'None'
                  : 'Default'}
            </span>
            <ChevronRight className="h-4 w-4" />
          </div>
        </button>

        <div className="px-3.5 py-3 flex flex-col gap-3">
          <div>
            <div className="flex items-center justify-between text-xs text-slate-300 mb-1.5">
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
              className="w-full accent-blue-600 cursor-pointer"
            />
          </div>

          <div>
            <div className="flex items-center justify-between text-xs text-slate-300 mb-1.5">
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
              className="w-full accent-blue-600 cursor-pointer"
            />
          </div>
        </div>

        <div className="min-h-[48px] px-3.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 text-sm text-slate-100">
            <HardDrive className="h-4 w-4 text-slate-400" aria-hidden="true" />
            <span>Automount USB drive</span>
          </div>
          <ToggleSwitch
            checked={settings.automount_usb}
            onChange={(v) => patchSettings({ automount_usb: v })}
          />
        </div>
      </div>

      {/* Grouped Card — System Info */}
      <div className="rounded-2xl border border-[#24324a] bg-[#151e32] divide-y divide-[#24324a] overflow-hidden">
        <div className="min-h-[48px] px-3.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 text-sm text-slate-100">
            <Info className="h-4 w-4 text-slate-400" aria-hidden="true" />
            <span>EchoServer Version</span>
          </div>
          <span className="font-mono text-xs text-slate-400">
            v{settings.version}
          </span>
        </div>

        <button
          type="button"
          disabled={checkingUpdate}
          onClick={handleCheckUpdate}
          className="w-full min-h-[48px] px-3.5 flex items-center justify-between gap-3 text-left cursor-pointer disabled:opacity-50"
        >
          <div className="flex items-center gap-3 text-sm text-slate-100">
            <RefreshCw
              className={`h-4 w-4 text-slate-400 ${checkingUpdate ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>Check for updates</span>
          </div>
          <div className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-300">
            <span>{checkingUpdate ? 'Checking...' : (updateMsg ?? 'Up to date')}</span>
            <ChevronRight className="h-4 w-4 text-slate-400" />
          </div>
        </button>

        {installPrompt && (
          <button
            type="button"
            onClick={async () => {
              await installPrompt.prompt()
              setInstallPrompt(null)
            }}
            className="w-full min-h-[48px] px-3.5 flex items-center justify-between gap-3 text-left cursor-pointer"
          >
            <div className="flex items-center gap-3 text-sm font-semibold text-blue-400">
              <Download className="h-4 w-4" aria-hidden="true" />
              <span>Install EchoServer App</span>
            </div>
            <ChevronRight className="h-4 w-4 text-slate-400" />
          </button>
        )}
      </div>

      {/* Grouped Card — Power & Session */}
      <div className="rounded-2xl border border-[#24324a] bg-[#151e32] divide-y divide-[#24324a] overflow-hidden">
        <button
          type="button"
          onClick={() => {
            setPowerPassword('')
            setPowerError(null)
            setPowerConfirm('reboot')
          }}
          className="w-full min-h-[48px] px-3.5 flex items-center justify-between gap-3 text-left cursor-pointer"
        >
          <div className="flex items-center gap-3 text-sm font-semibold text-amber-300">
            <RotateCw className="h-4 w-4" aria-hidden="true" />
            <span>Restart Host</span>
          </div>
          <ChevronRight className="h-4 w-4 text-slate-400" />
        </button>

        <button
          type="button"
          onClick={() => {
            setPowerPassword('')
            setPowerError(null)
            setPowerConfirm('shutdown')
          }}
          className="w-full min-h-[48px] px-3.5 flex items-center justify-between gap-3 text-left cursor-pointer"
        >
          <div className="flex items-center gap-3 text-sm font-semibold text-red-400">
            <Power className="h-4 w-4" aria-hidden="true" />
            <span>Shutdown Host</span>
          </div>
          <ChevronRight className="h-4 w-4 text-slate-400" />
        </button>

        <button
          type="button"
          onClick={() => {
            if (!confirmLogout) {
              setConfirmLogout(true)
              return
            }
            setConfirmLogout(false)
            void handleLogout()
          }}
          className={`w-full min-h-[48px] px-3.5 flex items-center justify-between gap-3 text-left cursor-pointer transition-colors ${
            confirmLogout ? 'bg-red-500/15' : ''
          }`}
        >
          <div className="flex items-center gap-3 text-sm font-semibold text-red-400">
            <LogOut className="h-4 w-4" aria-hidden="true" />
            <span>{confirmLogout ? 'Are you sure?' : 'Logout'}</span>
          </div>
          <ChevronRight className="h-4 w-4 text-slate-400" />
        </button>
      </div>

      {powerConfirm && (
        <form
          onSubmit={(e) => handlePower(e, powerConfirm)}
          className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-3.5 flex flex-col gap-2.5"
        >
          <span className="text-xs font-medium text-amber-200">
            Enter password to {powerConfirm === 'reboot' ? 'restart' : 'shutdown'} host:
          </span>
          <input
            type="password"
            value={powerPassword}
            onChange={(e) => setPowerPassword(e.target.value)}
            placeholder="Password"
            autoFocus
            className="h-10 w-full rounded-xl border border-amber-500/30 bg-[#090d16] px-3 text-sm text-slate-100 placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
          />
          {powerError && (
            <span className="text-xs text-red-400">{powerError}</span>
          )}
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setPowerConfirm(null)
                setPowerPassword('')
                setPowerError(null)
              }}
              className="h-9 px-3 rounded-lg text-xs text-slate-300 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={powerSubmitting || !powerPassword}
              className="h-9 px-3.5 rounded-lg bg-amber-500 text-xs font-semibold text-slate-950 disabled:opacity-50 cursor-pointer"
            >
              {powerSubmitting ? 'Verifying...' : 'Confirm'}
            </button>
          </div>
        </form>
      )}
    </div>
  )
}
