import { useEffect, useRef, useState } from 'react'
import { MoreVertical, Power, RotateCw } from 'lucide-react'
import { apiFetch, ApiError } from '../api/client'
import type { AppSummary } from '../pages/DashboardPage'

interface AppCardMenuProps {
  app: AppSummary
  hostIp: string
  onActionComplete: () => void
  onManage: (app: AppSummary) => void
  onError: (msg: string) => void
}

export function AppCardMenu({
  app,
  hostIp,
  onActionComplete,
  onManage,
  onError,
}: AppCardMenuProps) {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState<string | null>(null)
  const [confirmUninstall, setConfirmUninstall] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onOutside = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false)
        setConfirmUninstall(false)
      }
    }
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false)
        setConfirmUninstall(false)
      }
    }
    document.addEventListener('mousedown', onOutside)
    window.addEventListener('keydown', onEsc)
    return () => {
      document.removeEventListener('mousedown', onOutside)
      window.removeEventListener('keydown', onEsc)
    }
  }, [open])

  const isRunning = app.running_count > 0

  async function runAction(action: string, removeData = false) {
    setBusy(action)
    try {
      await apiFetch(`/api/apps/${encodeURIComponent(app.id)}/action`, {
        method: 'POST',
        body: JSON.stringify({ action, remove_data: removeData }),
      })
      setOpen(false)
      setConfirmUninstall(false)
      onActionComplete()
    } catch (err) {
      onError(err instanceof ApiError ? err.message : `Failed to ${action}`)
    } finally {
      setBusy(null)
    }
  }

  function handleOpenApp() {
    if (app.url_port) {
      window.open(`http://${hostIp}:${app.url_port}`, '_blank', 'noopener')
    }
    setOpen(false)
  }

  return (
    <div
      ref={ref}
      className="absolute top-3 right-3 z-20"
      onClick={(e) => e.stopPropagation()}
    >
      <button
        type="button"
        title="App Menu"
        onClick={() => setOpen((v) => !v)}
        className={`h-7 w-7 rounded-lg border border-[#24324a] bg-[#0f172a] hover:bg-[#1e293b] flex items-center justify-center text-slate-300 transition-opacity cursor-pointer ${
          open ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
        }`}
      >
        <MoreVertical className="h-3.5 w-3.5" />
      </button>

      {open && (
        <div className="absolute right-0 top-full mt-1.5 w-44 rounded-xl border border-[#24324a] bg-[#111827] shadow-2xl overflow-hidden text-xs">
          <div className="py-1 flex flex-col">
            <button
              type="button"
              disabled={!app.url_port || busy !== null}
              onClick={handleOpenApp}
              className="px-3.5 py-2 text-left text-slate-200 hover:bg-[#151e32] disabled:text-slate-500 disabled:hover:bg-transparent cursor-pointer"
            >
              Open{app.url_port ? ` :${app.url_port}` : ''}
            </button>
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => {
                setOpen(false)
                onManage(app)
              }}
              className="px-3.5 py-2 text-left text-slate-200 hover:bg-[#151e32] cursor-pointer"
            >
              Manage
            </button>
            <button
              type="button"
              disabled={busy !== null || !app.has_compose}
              onClick={() => runAction('update')}
              className="px-3.5 py-2 text-left text-slate-200 hover:bg-[#151e32] disabled:text-slate-500 disabled:hover:bg-transparent cursor-pointer"
            >
              {busy === 'update' ? 'Checking...' : 'Check update'}
            </button>

            {!confirmUninstall ? (
              <button
                type="button"
                disabled={busy !== null}
                onClick={() => setConfirmUninstall(true)}
                className="px-3.5 py-2 text-left text-red-400 hover:bg-red-500/10 cursor-pointer"
              >
                Uninstall
              </button>
            ) : (
              <div className="px-3 py-2 bg-red-500/10 flex items-center justify-between gap-2">
                <span className="text-[11px] text-red-300">Confirm?</span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => runAction('uninstall', false)}
                    className="px-2 py-0.5 rounded bg-red-500/20 text-red-300 hover:bg-red-500/30 cursor-pointer"
                  >
                    Yes
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmUninstall(false)}
                    className="px-1.5 py-0.5 rounded text-slate-400 hover:text-slate-200 cursor-pointer"
                  >
                    No
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="border-t border-[#1e293b] grid grid-cols-2 divide-x divide-[#1e293b]">
            <button
              type="button"
              title="Restart"
              disabled={busy !== null}
              onClick={() => runAction('restart')}
              className="h-9 flex items-center justify-center text-slate-300 hover:bg-[#151e32] disabled:opacity-50 cursor-pointer"
            >
              <RotateCw className={`h-3.5 w-3.5 ${busy === 'restart' ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              title={isRunning ? 'Stop' : 'Start'}
              disabled={busy !== null}
              onClick={() => runAction(isRunning ? 'stop' : 'start')}
              className={`h-9 flex items-center justify-center hover:bg-[#151e32] disabled:opacity-50 cursor-pointer ${
                isRunning ? 'text-emerald-400' : 'text-red-400'
              }`}
            >
              <Power className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
