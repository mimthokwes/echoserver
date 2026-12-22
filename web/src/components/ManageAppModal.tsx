import { useEffect, useState } from 'react'
import { ArrowLeft, ExternalLink, X } from 'lucide-react'
import { apiFetch, ApiError } from '../api/client'
import type {
  AppSummary,
  ComposeResponse,
  ComposeServiceConfig,
} from '../types/app'
import { AppIcon } from './AppIcon'
import { ContainerLogsView } from './ContainerLogsView'
import { ContainerShellView } from './ContainerShellView'
import { AppSettingsTab } from './organisms/apps/AppSettingsTab'
import { Badge, Button, Modal } from './ui'

interface ManageAppModalProps {
  app: AppSummary | null
  hostIp: string
  onClose: () => void
  onSaved: () => void
}

export function ManageAppModal({
  app,
  hostIp,
  onClose,
  onSaved,
}: ManageAppModalProps) {
  const [data, setData] = useState<ComposeResponse | null>(null)
  const [services, setServices] = useState<ComposeServiceConfig[]>([])
  const [selectedIdx, setSelectedIdx] = useState(0)
  const [tab, setTab] = useState<'config' | 'logs' | 'shell'>('config')
  const [titleInput, setTitleInput] = useState('')
  const [iconUrlInput, setIconUrlInput] = useState('')
  const [metaDirty, setMetaDirty] = useState(false)
  const [composeDirty, setComposeDirty] = useState(false)
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!app) return
    setLoading(true)
    setError(null)
    setTab('config')
    setSelectedIdx(0)
    setTitleInput(app.name !== app.id ? app.name : '')
    setIconUrlInput(app.icon_url ?? '')
    setMetaDirty(false)
    setComposeDirty(false)

    apiFetch<ComposeResponse>(`/api/apps/${encodeURIComponent(app.id)}/compose`)
      .then((res) => {
        setData(res)
        setServices(res.services)
      })
      .catch((err) => {
        setError(err instanceof ApiError ? err.message : 'Failed to load app config')
      })
      .finally(() => setLoading(false))
  }, [app])

  if (!app) return null

  const active = services[selectedIdx]
  const canSave = metaDirty || (Boolean(data?.editable) && composeDirty)

  function updateActive(updater: (svc: ComposeServiceConfig) => ComposeServiceConfig) {
    setComposeDirty(true)
    setServices((prev) =>
      prev.map((s, idx) => (idx === selectedIdx ? updater(s) : s)),
    )
  }

  async function handleSave() {
    if (!app || !canSave) return
    setSaving(true)
    setError(null)
    try {
      if (metaDirty) {
        await apiFetch(`/api/apps/${encodeURIComponent(app.id)}/meta`, {
          method: 'PUT',
          body: JSON.stringify({
            title: titleInput,
            icon_url: iconUrlInput,
          }),
        })
      }
      if (data?.editable && composeDirty) {
        await apiFetch(`/api/apps/${encodeURIComponent(app.id)}/compose`, {
          method: 'PUT',
          body: JSON.stringify({ services }),
        })
      }
      onSaved()
      onClose()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to save app settings')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal open={!!app} onClose={onClose} maxWidthClass="max-w-4xl" mobileFullScreen>
      <div className="h-full md:h-auto md:max-h-[85vh] flex flex-col bg-[#090d16] md:bg-transparent">
        {/* Header */}
        <div className="px-4 md:px-6 py-3 md:py-4 border-b border-[#1e293b] bg-[#0f172a] md:bg-transparent flex items-center justify-between gap-3 md:gap-4 shrink-0">
          <div className="flex items-center gap-2.5 md:gap-3 min-w-0">
            <button
              type="button"
              onClick={onClose}
              aria-label="Back"
              className="md:hidden h-11 w-11 shrink-0 rounded-xl border border-[#24324a] bg-[#151e32] flex items-center justify-center text-slate-200 cursor-pointer"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <div className="hidden md:block">
              <AppIcon
                name={titleInput.trim() || app.name}
                iconUrl={iconUrlInput}
                images={app.images}
                initials={app.initials}
                color={app.color}
                size="sm"
              />
            </div>
            <div className="min-w-0">
              <div className="text-sm md:text-base font-semibold text-slate-50 truncate">
                {app.name}
              </div>
              <div className="md:hidden text-[11px] text-emerald-300 truncate">
                {app.running_count}/{app.total_count} Running
                {app.url_port ? ` · :${app.url_port}` : ''}
              </div>
            </div>
            <div className="hidden md:block">
              <Badge tone={app.running_count === app.total_count ? 'success' : 'warning'}>
                {app.running_count}/{app.total_count}
              </Badge>
            </div>
          </div>

          {active && (
            <div className="hidden lg:flex items-center gap-2 rounded-full border border-[#24324a] bg-[#0b1120] px-3 py-1 text-[11px] font-mono text-slate-400">
              <span>{active.container_id ?? 'not created'}</span>
              <span>·</span>
              <span className={active.running ? 'text-emerald-400' : 'text-slate-500'}>
                {active.running ? 'running' : 'stopped'}
              </span>
            </div>
          )}

          <div className="flex items-center gap-2 shrink-0">
            {app.url_port && (
              <Button
                size="sm"
                className="h-11 md:h-8 px-3.5 md:px-3 rounded-xl md:rounded-lg"
                onClick={() =>
                  window.open(`http://${hostIp}:${app.url_port}`, '_blank', 'noopener')
                }
              >
                <span className="md:hidden">Open</span>
                <span className="hidden md:inline">Open :{app.url_port}</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </Button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="hidden md:flex h-8 w-8 rounded-lg border border-[#24324a] bg-[#111827] hover:bg-[#1e293b] items-center justify-center text-slate-400 hover:text-slate-200 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 flex flex-col md:flex-row min-h-0 overflow-hidden">
          {/* Mobile Container Selector Chips */}
          {services.length > 0 && (
            <div className="md:hidden shrink-0 px-4 pt-2.5 flex items-center gap-1.5 overflow-x-auto">
              {services.map((svc, idx) => (
                <button
                  key={svc.name}
                  type="button"
                  onClick={() => setSelectedIdx(idx)}
                  className={`h-7 px-2.5 shrink-0 rounded-lg text-[11px] font-medium inline-flex items-center gap-1.5 border transition-colors cursor-pointer ${
                    idx === selectedIdx
                      ? 'border-[#2563eb] bg-[#151e32] text-white font-semibold'
                      : 'border-[#24324a] bg-[#0b1120] text-slate-400'
                  }`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full shrink-0 ${
                      svc.running ? 'bg-emerald-400' : 'bg-red-400'
                    }`}
                  />
                  <span>{svc.name}</span>
                </button>
              ))}
            </div>
          )}

          {/* Desktop Left Services Sidebar */}
          <aside className="hidden md:flex w-44 shrink-0 border-r border-[#1e293b] p-3 flex-col gap-1.5 overflow-y-auto">
            {services.map((svc, idx) => (
              <button
                key={svc.name}
                type="button"
                onClick={() => setSelectedIdx(idx)}
                className={`w-full px-3 py-2 rounded-xl text-left text-xs flex items-center gap-2.5 border transition-colors cursor-pointer ${
                  idx === selectedIdx
                    ? 'border-[#2563eb] bg-[#151e32] text-slate-100 font-medium'
                    : 'border-transparent text-slate-400 hover:text-slate-200 hover:bg-[#111827]'
                }`}
              >
                <span
                  className={`h-2 w-2 rounded-full shrink-0 ${
                    svc.running ? 'bg-emerald-400' : 'bg-red-400'
                  }`}
                />
                <span className="truncate">{svc.name}</span>
              </button>
            ))}
          </aside>

          {/* Right Panel */}
          <div className="flex-1 flex flex-col min-w-0 min-h-0">
            {/* Mobile Segmented Tabs */}
            <div className="md:hidden px-4 pt-3 pb-2 shrink-0">
              <div className="h-11 rounded-xl border border-[#24324a] bg-[#111827] p-1 grid grid-cols-3 gap-1">
                {([
                  { id: 'config', label: 'Env & Ports' },
                  { id: 'logs', label: 'Logs' },
                  { id: 'shell', label: 'Shell' },
                ] as const).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setTab(t.id)}
                    className={`rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                      tab === t.id
                        ? 'bg-[#1e293b] text-slate-50'
                        : 'text-slate-400'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Desktop Pill Tabs */}
            <div className="hidden md:flex px-6 pt-4 pb-3 items-center gap-2">
              {(['config', 'logs', 'shell'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTab(t)}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-medium capitalize transition-colors cursor-pointer ${
                    tab === t
                      ? 'bg-[#2563eb] text-white'
                      : 'bg-[#151e32] text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>

            <div className="flex-1 overflow-y-auto px-4 md:px-6 pb-5">
              {loading && (
                <p className="text-xs text-slate-400 py-8">Loading configuration...</p>
              )}

              {error && (
                <div className="mb-4 rounded-xl border border-red-500/20 bg-red-500/10 px-4 py-2.5 text-xs text-red-300">
                  {error}
                </div>
              )}

              {!loading && tab === 'config' && (
                <div className="flex flex-col gap-5">
                  <div className="rounded-xl border border-[#24324a] bg-[#111827]/70 p-4 flex flex-col gap-3.5">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                      <div>
                        <label className="block text-xs font-medium text-slate-300 mb-1.5">
                          Title
                        </label>
                        <input
                          type="text"
                          value={titleInput}
                          placeholder={app.id}
                          onChange={(e) => {
                            setTitleInput(e.target.value)
                            setMetaDirty(true)
                          }}
                          className="h-9 w-full rounded-lg border border-[#24324a] bg-[#0b1120] px-3 text-xs text-slate-100 placeholder:text-slate-500 focus:border-[#2563eb] focus:outline-none"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-slate-300 mb-1.5">
                          Icon URL
                        </label>
                        <div className="flex items-center gap-2.5">
                          <AppIcon
                            name={titleInput.trim() || app.name}
                            iconUrl={iconUrlInput}
                            images={app.images}
                            initials={app.initials}
                            color={app.color}
                            size="sm"
                          />
                          <input
                            type="text"
                            value={iconUrlInput}
                            placeholder="https://... (kosongkan untuk default)"
                            onChange={(e) => {
                              setIconUrlInput(e.target.value)
                              setMetaDirty(true)
                            }}
                            className="h-9 flex-1 min-w-0 rounded-lg border border-[#24324a] bg-[#0b1120] px-3 text-xs text-slate-100 font-mono placeholder:text-slate-500 focus:border-[#2563eb] focus:outline-none"
                          />
                        </div>
                      </div>
                    </div>
                  </div>

                  {active && (
                    <AppSettingsTab
                      service={active}
                      containerId={active.container_id}
                      editable={Boolean(data?.editable)}
                      onChange={updateActive}
                    />
                  )}
                </div>
              )}

              {!loading && active && tab === 'logs' && (
                <ContainerLogsView
                  containerId={active.container_id}
                  serviceName={active.name}
                />
              )}

              {!loading && active && tab === 'shell' && (
                <ContainerShellView containerId={active.container_id} />
              )}
            </div>

            {/* Mobile Sticky Footer */}
            {canSave && tab === 'config' && (
              <div className="md:hidden px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] border-t border-[#24324a] bg-[#0f172a] shrink-0">
                <Button
                  disabled={saving}
                  onClick={handleSave}
                  className="w-full h-12 rounded-xl text-sm font-semibold"
                >
                  {saving
                    ? 'Saving...'
                    : composeDirty
                      ? 'Save & Restart Container'
                      : 'Save'}
                </Button>
              </div>
            )}

            {/* Desktop Footer */}
            <div className="hidden md:flex px-6 py-3.5 border-t border-[#1e293b] items-center justify-between">
              <span className="text-[11px] text-slate-500 font-mono">
                {data?.compose_path ?? ''}
              </span>
              <div className="flex items-center gap-2">
                <Button variant="secondary" size="sm" onClick={onClose}>
                  Cancel
                </Button>
                {canSave && tab === 'config' && (
                  <Button size="sm" disabled={saving} onClick={handleSave}>
                    {saving ? 'Saving...' : 'Save'}
                  </Button>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </Modal>
  )
}
