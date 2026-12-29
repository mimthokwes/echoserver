import { useCallback, useEffect, useRef, useState } from 'react'
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Download,
  RefreshCw,
  X,
} from 'lucide-react'
import { apiFetch, ApiError } from '../api/client'
import type {
  AppSummary,
  AppUpdateCheckResponse,
  ServiceUpdateStatus,
} from '../types/app'
import { Button, Modal } from './ui'

interface AppUpdateModalProps {
  app: AppSummary | null
  onClose: () => void
  onUpdated: (message?: string) => void
}

function shortDigest(digest: string | null): string {
  if (!digest) return '—'
  const clean = digest.replace(/^sha256:/, '')
  return clean.slice(0, 12)
}

export function AppUpdateModal({
  app,
  onClose,
  onUpdated,
}: AppUpdateModalProps) {
  const [checking, setChecking] = useState(false)
  const [updating, setUpdating] = useState(false)
  const [updateStage, setUpdateStage] = useState<string | null>(null)
  const [data, setData] = useState<AppUpdateCheckResponse | null>(null)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [error, setError] = useState<string | null>(null)
  const pollRef = useRef<number | null>(null)

  useEffect(() => {
    return () => {
      if (pollRef.current !== null) {
        window.clearInterval(pollRef.current)
      }
    }
  }, [])

  const runCheck = useCallback(async (targetApp: AppSummary) => {
    setChecking(true)
    setError(null)
    try {
      const res = await apiFetch<AppUpdateCheckResponse>(
        `/api/apps/${encodeURIComponent(targetApp.id)}/check-update`,
        { method: 'POST' },
      )
      setData(res)
      const updatable = res.services
        .filter((s) => s.has_update)
        .map((s) => s.service)
      setSelected(new Set(updatable))
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'Failed to check for updates',
      )
    } finally {
      setChecking(false)
    }
  }, [])

  useEffect(() => {
    if (!app) {
      setData(null)
      setSelected(new Set())
      setError(null)
      return
    }
    runCheck(app)
  }, [app, runCheck])

  if (!app) return null

  const services = data?.services ?? []
  const updatableServices = services.filter((s) => s.has_update)
  const allUpdatableSelected =
    updatableServices.length > 0 &&
    updatableServices.every((s) => selected.has(s.service))

  function toggleService(svc: ServiceUpdateStatus) {
    if (updating || checking) return
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(svc.service)) {
        next.delete(svc.service)
      } else {
        next.add(svc.service)
      }
      return next
    })
  }

  function toggleAllUpdatable() {
    if (updating || checking) return
    if (allUpdatableSelected) {
      setSelected(new Set())
    } else {
      setSelected(new Set(updatableServices.map((s) => s.service)))
    }
  }

  async function handleApplySelected() {
    if (!app || selected.size === 0) return
    setUpdating(true)
    setError(null)
    setUpdateStage('Starting update...')
    try {
      await apiFetch<{ status: string; stage?: string | null }>(
        `/api/apps/${encodeURIComponent(app.id)}/update`,
        {
          method: 'POST',
          body: JSON.stringify({
            services: Array.from(selected),
          }),
        },
      )
      setUpdateStage('Pulling selected images & recreating containers...')

      const startedAt = Date.now()
      const poll = window.setInterval(async () => {
        if (Date.now() - startedAt > 600_000) {
          window.clearInterval(poll)
          pollRef.current = null
          setUpdating(false)
          setUpdateStage(null)
          setError('Update timed out after 10 minutes.')
          return
        }
        try {
          const st = await apiFetch<{
            status: string
            stage?: string | null
            message?: string | null
            error?: string | null
          }>(`/api/apps/${encodeURIComponent(app.id)}/update-status`)
          if (st.stage) {
            setUpdateStage(st.stage)
          }
          if (st.status === 'done') {
            window.clearInterval(poll)
            pollRef.current = null
            setUpdating(false)
            setUpdateStage(null)
            onUpdated(st.message ?? undefined)
            onClose()
          } else if (st.status === 'error') {
            window.clearInterval(poll)
            pollRef.current = null
            setUpdating(false)
            setUpdateStage(null)
            setError(st.error ?? 'Failed to update')
          }
        } catch {
          // ignore transient poll errors
        }
      }, 2000)
      pollRef.current = poll
    } catch (err) {
      setUpdating(false)
      setUpdateStage(null)
      setError(err instanceof ApiError ? err.message : 'Failed to update')
    }
  }

  return (
    <Modal
      open={true}
      onClose={updating ? () => {} : onClose}
      maxWidthClass="max-w-lg"
    >
      <div className="p-5 md:p-6 flex flex-col gap-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="h-9 w-9 rounded-xl bg-[#2563eb]/15 border border-[#2563eb]/30 flex items-center justify-center text-blue-400 shrink-0">
              <Download className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-base font-semibold text-slate-50 truncate">
                Check Updates · {app.name}
              </h3>
              <p className="text-xs text-slate-400">
                {checking
                  ? 'Checking container registries...'
                  : updatableServices.length > 0
                    ? `${updatableServices.length} image update${updatableServices.length > 1 ? 's' : ''} available`
                    : data
                      ? 'All images are up to date'
                      : 'Inspecting services'}
              </p>
            </div>
          </div>
          {!updating && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="h-9 w-9 rounded-xl border border-[#24324a] bg-[#111827] hover:bg-[#1e293b] flex items-center justify-center text-slate-400 hover:text-slate-200 cursor-pointer shrink-0"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {checking && (
          <div className="rounded-xl border border-[#24324a] bg-[#151e32] px-4 py-6 flex items-center justify-center gap-2.5 text-xs text-slate-300">
            <RefreshCw className="h-4 w-4 animate-spin text-blue-400" />
            <span>Checking remote registries (Docker Hub, ghcr.io)...</span>
          </div>
        )}

        {!checking && data && (
          <div className="flex flex-col gap-2.5">
            {updatableServices.length > 1 && (
              <div className="flex items-center justify-between px-1">
                <span className="text-[11px] text-slate-400">
                  Select containers to update
                </span>
                <button
                  type="button"
                  onClick={toggleAllUpdatable}
                  disabled={updating}
                  className="text-[11px] font-medium text-blue-400 hover:text-blue-300 cursor-pointer disabled:opacity-50"
                >
                  {allUpdatableSelected ? 'Deselect all' : 'Select all updates'}
                </button>
              </div>
            )}

            <div className="max-h-72 overflow-y-auto flex flex-col gap-2 pr-0.5">
              {services.map((svc) => {
                const isChecked = selected.has(svc.service)
                const canSelect = svc.status !== 'local_only'

                return (
                  <label
                    key={svc.service}
                    className={`rounded-xl border p-3 flex items-start gap-3 transition-colors ${
                      isChecked
                        ? 'border-blue-500/40 bg-[#151e32]'
                        : 'border-[#24324a] bg-[#111827]/70'
                    } ${canSelect && !updating ? 'cursor-pointer hover:border-slate-500/50' : 'opacity-80'}`}
                  >
                    <input
                      type="checkbox"
                      checked={isChecked}
                      disabled={!canSelect || updating}
                      onChange={() => toggleService(svc)}
                      className="sr-only"
                    />
                    <span
                      className={`mt-0.5 h-4 w-4 rounded border flex items-center justify-center shrink-0 transition-colors ${
                        isChecked
                          ? 'bg-[#2563eb] border-[#2563eb] text-white'
                          : 'border-slate-600 bg-[#0f172a]'
                      } ${!canSelect ? 'opacity-40' : ''}`}
                    >
                      {isChecked && <Check className="h-3 w-3 stroke-[3]" />}
                    </span>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-100 truncate">
                          {svc.container_name || svc.service}
                        </span>

                        {svc.status === 'update_available' && (
                          <span className="shrink-0 rounded-full bg-amber-500/15 border border-amber-500/30 px-2 py-0.5 text-[10px] font-medium text-amber-300">
                            Update available
                          </span>
                        )}
                        {svc.status === 'up_to_date' && (
                          <span className="shrink-0 inline-flex items-center gap-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 px-2 py-0.5 text-[10px] font-medium text-emerald-300">
                            <CheckCircle2 className="h-2.5 w-2.5" />
                            Up to date
                          </span>
                        )}
                        {svc.status === 'local_only' && (
                          <span className="shrink-0 rounded-full bg-slate-500/15 border border-slate-500/30 px-2 py-0.5 text-[10px] font-medium text-slate-300">
                            Local image
                          </span>
                        )}
                        {svc.status === 'error' && (
                          <span className="shrink-0 inline-flex items-center gap-1 rounded-full bg-red-500/15 border border-red-500/30 px-2 py-0.5 text-[10px] font-medium text-red-300">
                            <AlertCircle className="h-2.5 w-2.5" />
                            Check failed
                          </span>
                        )}
                      </div>

                      <div className="mt-1 text-[11px] font-mono text-slate-400 truncate">
                        {svc.image || 'No image'}
                      </div>

                      {svc.status === 'update_available' && (
                        <div className="mt-1 text-[10px] font-mono text-slate-500">
                          {shortDigest(svc.current_digest)} →{' '}
                          <span className="text-amber-300">
                            {shortDigest(svc.latest_digest)}
                          </span>
                        </div>
                      )}

                      {svc.error && (
                        <div className="mt-1 text-[10px] text-red-400 break-words">
                          {svc.error}
                        </div>
                      )}
                    </div>
                  </label>
                )
              })}
            </div>
          </div>
        )}

        {updating && (
          <div className="rounded-xl border border-blue-500/20 bg-blue-500/10 px-3.5 py-2.5 flex items-center gap-2.5 text-xs text-blue-200">
            <RefreshCw className="h-3.5 w-3.5 animate-spin shrink-0" />
            <span>
              {updateStage ?? 'Pulling selected images & recreating containers...'}
            </span>
          </div>
        )}

        {error && (
          <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-300 break-words">
            {error}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
          {!checking && !updating && (
            <Button
              variant="secondary"
              size="md"
              className="px-3 sm:px-4 text-xs sm:text-sm"
              onClick={() => runCheck(app)}
            >
              <RefreshCw className="h-3.5 w-3.5 shrink-0" />
              Re-check
            </Button>
          )}
          <Button
            variant="secondary"
            size="md"
            className="px-3 sm:px-4 text-xs sm:text-sm"
            disabled={updating}
            onClick={onClose}
          >
            Close
          </Button>
          <Button
            variant="primary"
            size="md"
            className="px-3 sm:px-4 text-xs sm:text-sm"
            disabled={checking || updating || selected.size === 0}
            onClick={handleApplySelected}
          >
            <Download className="h-3.5 w-3.5 shrink-0" />
            {updating
              ? 'Updating...'
              : `Update${selected.size > 0 ? ` (${selected.size})` : ''}`}
          </Button>
        </div>
      </div>
    </Modal>
  )
}
