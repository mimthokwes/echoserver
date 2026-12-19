import { useEffect, useState } from 'react'
import { ExternalLink, Plus, X } from 'lucide-react'
import { apiFetch, ApiError } from '../api/client'
import type { AppSummary } from '../pages/DashboardPage'
import { ContainerLogsView } from './ContainerLogsView'
import { ContainerShellView } from './ContainerShellView'
import { Badge, Button, Modal } from './ui'

interface PortMapping {
  host: string
  container: string
  protocol: string
}

interface VolumeMapping {
  host: string
  container: string
}

interface EnvVar {
  key: string
  value: string
}

export interface ComposeServiceConfig {
  name: string
  image: string
  ports: PortMapping[]
  volumes: VolumeMapping[]
  environment: EnvVar[]
  container_id: string | null
  running: boolean
}

interface ComposeResponse {
  app_id: string
  compose_path: string
  editable: boolean
  services: ComposeServiceConfig[]
}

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
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!app) return
    setLoading(true)
    setError(null)
    setTab('config')
    setSelectedIdx(0)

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

  function updateActive(updater: (svc: ComposeServiceConfig) => ComposeServiceConfig) {
    setServices((prev) =>
      prev.map((s, idx) => (idx === selectedIdx ? updater(s) : s)),
    )
  }

  async function handleSave() {
    if (!app || !data?.editable) return
    setSaving(true)
    setError(null)
    try {
      await apiFetch(`/api/apps/${encodeURIComponent(app.id)}/compose`, {
        method: 'PUT',
        body: JSON.stringify({ services }),
      })
      onSaved()
      onClose()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to save compose')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal open={!!app} onClose={onClose} maxWidthClass="max-w-4xl">
      <div className="flex flex-col max-h-[85vh]">
        {/* Header */}
        <div className="px-6 py-4 border-b border-[#1e293b] flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div
              className="h-9 w-9 rounded-xl flex items-center justify-center text-white font-bold text-sm"
              style={{ backgroundColor: app.color }}
            >
              {app.initials}
            </div>
            <span className="text-base font-semibold text-slate-50">
              {app.name}
            </span>
            <Badge tone={app.running_count === app.total_count ? 'success' : 'warning'}>
              {app.running_count}/{app.total_count}
            </Badge>
          </div>

          {active && (
            <div className="hidden sm:flex items-center gap-2 rounded-full border border-[#24324a] bg-[#0b1120] px-3 py-1 text-[11px] font-mono text-slate-400">
              <span>{active.container_id ?? 'not created'}</span>
              <span>·</span>
              <span className={active.running ? 'text-emerald-400' : 'text-slate-500'}>
                {active.running ? 'running' : 'stopped'}
              </span>
            </div>
          )}

          <div className="flex items-center gap-2">
            {app.url_port && (
              <Button
                size="sm"
                onClick={() =>
                  window.open(`http://${hostIp}:${app.url_port}`, '_blank', 'noopener')
                }
              >
                Open :{app.url_port}
                <ExternalLink className="h-3.5 w-3.5" />
              </Button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="h-8 w-8 rounded-lg border border-[#24324a] bg-[#111827] hover:bg-[#1e293b] flex items-center justify-center text-slate-400 hover:text-slate-200 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 flex min-h-0 overflow-hidden">
          {/* Left Services Sidebar */}
          <aside className="w-44 shrink-0 border-r border-[#1e293b] p-3 flex flex-col gap-1.5 overflow-y-auto">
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
          <div className="flex-1 flex flex-col min-w-0">
            <div className="px-6 pt-4 pb-3 flex items-center gap-2">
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

            <div className="flex-1 overflow-y-auto px-6 pb-5">
              {loading && (
                <p className="text-xs text-slate-400 py-8">Loading configuration...</p>
              )}

              {error && (
                <div className="mb-4 rounded-xl border border-red-500/20 bg-red-500/10 px-4 py-2.5 text-xs text-red-300">
                  {error}
                </div>
              )}

              {!loading && active && tab === 'config' && (
                <div className="flex flex-col gap-5">
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1.5">
                      Docker Image
                    </label>
                    <input
                      type="text"
                      disabled={!data?.editable}
                      value={active.image}
                      onChange={(e) =>
                        updateActive((s) => ({ ...s, image: e.target.value }))
                      }
                      className="h-9 w-full rounded-lg border border-[#24324a] bg-[#0b1120] px-3 text-xs text-slate-100 font-mono focus:border-[#2563eb] focus:outline-none disabled:opacity-60"
                    />
                  </div>

                  {/* Ports */}
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-xs font-medium text-slate-300">
                        Ports
                      </span>
                      {data?.editable && (
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() =>
                            updateActive((s) => ({
                              ...s,
                              ports: [
                                ...s.ports,
                                { host: '', container: '', protocol: 'TCP' },
                              ],
                            }))
                          }
                        >
                          <Plus className="h-3 w-3" /> Add
                        </Button>
                      )}
                    </div>
                    <div className="flex flex-col gap-2">
                      {active.ports.map((p, i) => (
                        <div key={i} className="grid grid-cols-[1fr_1fr_90px_28px] gap-2 items-center">
                          <input
                            placeholder="Host"
                            disabled={!data?.editable}
                            value={p.host}
                            onChange={(e) =>
                              updateActive((s) => ({
                                ...s,
                                ports: s.ports.map((item, idx) =>
                                  idx === i ? { ...item, host: e.target.value } : item,
                                ),
                              }))
                            }
                            className="h-8 rounded-lg border border-[#24324a] bg-[#0b1120] px-3 text-xs text-slate-100 font-mono focus:border-[#2563eb] focus:outline-none"
                          />
                          <input
                            placeholder="Container"
                            disabled={!data?.editable}
                            value={p.container}
                            onChange={(e) =>
                              updateActive((s) => ({
                                ...s,
                                ports: s.ports.map((item, idx) =>
                                  idx === i ? { ...item, container: e.target.value } : item,
                                ),
                              }))
                            }
                            className="h-8 rounded-lg border border-[#24324a] bg-[#0b1120] px-3 text-xs text-slate-100 font-mono focus:border-[#2563eb] focus:outline-none"
                          />
                          <select
                            disabled={!data?.editable}
                            value={p.protocol}
                            onChange={(e) =>
                              updateActive((s) => ({
                                ...s,
                                ports: s.ports.map((item, idx) =>
                                  idx === i ? { ...item, protocol: e.target.value } : item,
                                ),
                              }))
                            }
                            className="h-8 rounded-lg border border-[#24324a] bg-[#0b1120] px-2 text-xs text-slate-200 focus:border-[#2563eb] focus:outline-none"
                          >
                            <option value="TCP">TCP</option>
                            <option value="UDP">UDP</option>
                          </select>
                          {data?.editable && (
                            <button
                              type="button"
                              onClick={() =>
                                updateActive((s) => ({
                                  ...s,
                                  ports: s.ports.filter((_, idx) => idx !== i),
                                }))
                              }
                              className="h-7 w-7 flex items-center justify-center text-slate-500 hover:text-red-400 cursor-pointer"
                            >
                              ×
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Volumes */}
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-xs font-medium text-slate-300">
                        Volumes
                      </span>
                      {data?.editable && (
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() =>
                            updateActive((s) => ({
                              ...s,
                              volumes: [...s.volumes, { host: '', container: '' }],
                            }))
                          }
                        >
                          <Plus className="h-3 w-3" /> Add
                        </Button>
                      )}
                    </div>
                    <div className="flex flex-col gap-2">
                      {active.volumes.map((v, i) => (
                        <div key={i} className="grid grid-cols-[1fr_1fr_28px] gap-2 items-center">
                          <input
                            placeholder="Host path"
                            disabled={!data?.editable}
                            value={v.host}
                            onChange={(e) =>
                              updateActive((s) => ({
                                ...s,
                                volumes: s.volumes.map((item, idx) =>
                                  idx === i ? { ...item, host: e.target.value } : item,
                                ),
                              }))
                            }
                            className="h-8 rounded-lg border border-[#24324a] bg-[#0b1120] px-3 text-xs text-slate-100 font-mono focus:border-[#2563eb] focus:outline-none"
                          />
                          <input
                            placeholder="Container path"
                            disabled={!data?.editable}
                            value={v.container}
                            onChange={(e) =>
                              updateActive((s) => ({
                                ...s,
                                volumes: s.volumes.map((item, idx) =>
                                  idx === i ? { ...item, container: e.target.value } : item,
                                ),
                              }))
                            }
                            className="h-8 rounded-lg border border-[#24324a] bg-[#0b1120] px-3 text-xs text-slate-100 font-mono focus:border-[#2563eb] focus:outline-none"
                          />
                          {data?.editable && (
                            <button
                              type="button"
                              onClick={() =>
                                updateActive((s) => ({
                                  ...s,
                                  volumes: s.volumes.filter((_, idx) => idx !== i),
                                }))
                              }
                              className="h-7 w-7 flex items-center justify-center text-slate-500 hover:text-red-400 cursor-pointer"
                            >
                              ×
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Environment Variables */}
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-xs font-medium text-slate-300">
                        Environment Variables
                      </span>
                      {data?.editable && (
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() =>
                            updateActive((s) => ({
                              ...s,
                              environment: [
                                ...s.environment,
                                { key: '', value: '' },
                              ],
                            }))
                          }
                        >
                          <Plus className="h-3 w-3" /> Add
                        </Button>
                      )}
                    </div>
                    <div className="flex flex-col gap-2">
                      {active.environment.map((env, i) => (
                        <div key={i} className="grid grid-cols-[1fr_1fr_28px] gap-2 items-center">
                          <input
                            placeholder="KEY"
                            disabled={!data?.editable}
                            value={env.key}
                            onChange={(e) =>
                              updateActive((s) => ({
                                ...s,
                                environment: s.environment.map((item, idx) =>
                                  idx === i ? { ...item, key: e.target.value } : item,
                                ),
                              }))
                            }
                            className="h-8 rounded-lg border border-[#24324a] bg-[#0b1120] px-3 text-xs text-slate-100 font-mono focus:border-[#2563eb] focus:outline-none"
                          />
                          <input
                            placeholder="Value"
                            disabled={!data?.editable}
                            value={env.value}
                            onChange={(e) =>
                              updateActive((s) => ({
                                ...s,
                                environment: s.environment.map((item, idx) =>
                                  idx === i ? { ...item, value: e.target.value } : item,
                                ),
                              }))
                            }
                            className="h-8 rounded-lg border border-[#24324a] bg-[#0b1120] px-3 text-xs text-slate-100 font-mono focus:border-[#2563eb] focus:outline-none"
                          />
                          {data?.editable && (
                            <button
                              type="button"
                              onClick={() =>
                                updateActive((s) => ({
                                  ...s,
                                  environment: s.environment.filter((_, idx) => idx !== i),
                                }))
                              }
                              className="h-7 w-7 flex items-center justify-center text-slate-500 hover:text-red-400 cursor-pointer"
                            >
                              ×
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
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

            {/* Footer */}
            <div className="px-6 py-3.5 border-t border-[#1e293b] flex items-center justify-between">
              <span className="text-[11px] text-slate-500 font-mono">
                {data?.compose_path ?? ''}
              </span>
              <div className="flex items-center gap-2">
                <Button variant="secondary" size="sm" onClick={onClose}>
                  Cancel
                </Button>
                {data?.editable && tab === 'config' && (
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
