import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  Download,
  ExternalLink,
  MoreVertical,
  Power,
  RotateCw,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react'
import { apiFetch, ApiError } from '../api/client'
import type { AppSummary } from '../types/app'

interface AppCardMenuProps {
  app: AppSummary
  hostIp: string
  visible?: boolean
  onActionComplete: () => void
  onPendingActionChange?: (action: string | null) => void
  onManage: (app: AppSummary) => void
  onCheckUpdate: (app: AppSummary) => void
  onError: (msg: string) => void
  onNotice?: (msg: string) => void
}

interface AppActionResponse {
  ok?: boolean
  updated?: boolean
  message?: string
}

export function AppCardMenu({
  app,
  hostIp,
  visible = false,
  onActionComplete,
  onPendingActionChange,
  onManage,
  onCheckUpdate,
  onError,
  onNotice,
}: AppCardMenuProps) {
  const [open, setOpen] = useState(false)
  const [menuPos, setMenuPos] = useState<{ top: number; left: number } | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [confirmUninstall, setConfirmUninstall] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onOutside = (e: MouseEvent) => {
      const target = e.target as Node
      if (
        ref.current &&
        !ref.current.contains(target) &&
        (!menuRef.current || !menuRef.current.contains(target))
      ) {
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
    const onResize = () => {
      setOpen(false)
      setConfirmUninstall(false)
    }
    document.addEventListener('mousedown', onOutside)
    window.addEventListener('keydown', onEsc)
    window.addEventListener('resize', onResize)
    return () => {
      document.removeEventListener('mousedown', onOutside)
      window.removeEventListener('keydown', onEsc)
      window.removeEventListener('resize', onResize)
    }
  }, [open])

  const isRunning = app.running_count > 0

  async function runAction(action: string, removeData = false) {
    setBusy(action)
    onPendingActionChange?.(action)
    try {
      const res = await apiFetch<AppActionResponse>(
        `/api/apps/${encodeURIComponent(app.id)}/action`,
        {
          method: 'POST',
          body: JSON.stringify({ action, remove_data: removeData }),
        },
      )
      setOpen(false)
      setConfirmUninstall(false)
      onActionComplete()
      if (action === 'update' && res?.message) {
        onNotice?.(res.message)
      }
    } catch (err) {
      onError(err instanceof ApiError ? err.message : `Failed to ${action}`)
    } finally {
      setBusy(null)
      onPendingActionChange?.(null)
    }
  }

  function handleOpenApp() {
    if (app.url_port) {
      window.open(`http://${hostIp}:${app.url_port}`, '_blank', 'noopener')
    }
    setOpen(false)
  }

  function toggleMenu() {
    if (open) {
      setOpen(false)
      setConfirmUninstall(false)
      return
    }
    const rect = buttonRef.current?.getBoundingClientRect()
    if (rect) {
      const isMobile = window.innerWidth < 768
      const menuWidth = isMobile ? 208 : 176
      const estimatedHeight = isMobile ? 240 : 200
      const left = Math.max(
        12,
        Math.min(rect.right - menuWidth, window.innerWidth - menuWidth - 12),
      )
      const fitsBelow = rect.bottom + 6 + estimatedHeight <= window.innerHeight - 12
      const top = fitsBelow
        ? rect.bottom + 6
        : Math.max(12, rect.top - 6 - estimatedHeight)
      setMenuPos({ top, left })
    }
    setOpen(true)
  }

  const showTrigger = visible || open

  return (
    <div
      ref={ref}
      className="absolute top-1.5 right-1.5 md:top-3 md:right-3 z-20"
      onClick={(e) => e.stopPropagation()}
    >
      <button
        ref={buttonRef}
        type="button"
        title="App Menu"
        aria-label={`Actions for ${app.name}`}
        aria-expanded={open}
        onClick={toggleMenu}
        className={`h-10 w-10 md:h-7 md:w-7 flex items-center justify-center text-slate-300 hover:text-white transition-opacity cursor-pointer ${
          showTrigger
            ? 'opacity-100 pointer-events-auto'
            : 'opacity-0 pointer-events-none md:group-hover:opacity-100 md:group-hover:pointer-events-auto'
        }`}
      >
        <MoreVertical className="h-4 w-4 md:h-3.5 md:w-3.5" />
      </button>

      {open &&
        menuPos &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={menuRef}
            data-app-menu-sheet="true"
            role="menu"
            aria-label={`Actions for ${app.name}`}
            style={{ top: menuPos.top, left: menuPos.left }}
            onClick={(e) => e.stopPropagation()}
            className="fixed z-50 w-52 md:w-44 rounded-xl border border-[#24324a] bg-[#111827]/95 backdrop-blur-md shadow-2xl overflow-hidden text-sm md:text-xs"
          >
            <div className="py-1 flex flex-col">
              <button
                type="button"
                role="menuitem"
                disabled={!app.url_port || busy !== null}
                onClick={handleOpenApp}
                className="min-h-[42px] md:min-h-0 px-3.5 py-2.5 md:py-2 text-left text-slate-200 hover:bg-[#151e32] active:bg-[#1e293b] disabled:text-slate-500 disabled:hover:bg-transparent flex items-center gap-2.5 cursor-pointer"
              >
                <ExternalLink className="h-4 w-4 md:h-3.5 md:w-3.5 text-slate-400 shrink-0" />
                <span className="truncate">
                  Open{app.url_port ? ` :${app.url_port}` : ''}
                </span>
              </button>
              <button
                type="button"
                role="menuitem"
                disabled={busy !== null}
                onClick={() => {
                  setOpen(false)
                  onManage(app)
                }}
                className="min-h-[42px] md:min-h-0 px-3.5 py-2.5 md:py-2 text-left text-slate-200 hover:bg-[#151e32] active:bg-[#1e293b] flex items-center gap-2.5 cursor-pointer"
              >
                <SlidersHorizontal className="h-4 w-4 md:h-3.5 md:w-3.5 text-slate-400 shrink-0" />
                <span>Manage</span>
              </button>
              <button
                type="button"
                role="menuitem"
                disabled={busy !== null}
                onClick={() => {
                  setOpen(false)
                  onCheckUpdate(app)
                }}
                className="min-h-[42px] md:min-h-0 px-3.5 py-2.5 md:py-2 text-left text-slate-200 hover:bg-[#151e32] active:bg-[#1e293b] disabled:text-slate-500 disabled:hover:bg-transparent flex items-center gap-2.5 cursor-pointer"
              >
                <Download className="h-4 w-4 md:h-3.5 md:w-3.5 text-slate-400 shrink-0" />
                <span>Check update</span>
              </button>

              {!confirmUninstall ? (
                <button
                  type="button"
                  role="menuitem"
                  disabled={busy !== null}
                  onClick={() => setConfirmUninstall(true)}
                  className="min-h-[42px] md:min-h-0 px-3.5 py-2.5 md:py-2 text-left text-red-400 hover:bg-red-500/10 active:bg-red-500/15 flex items-center gap-2.5 cursor-pointer"
                >
                  <Trash2 className="h-4 w-4 md:h-3.5 md:w-3.5 shrink-0" />
                  <span>Uninstall</span>
                </button>
              ) : (
                <div className="min-h-[42px] md:min-h-0 px-3 py-2 bg-red-500/10 flex items-center justify-between gap-2">
                  <span className="text-xs md:text-[11px] font-medium text-red-300">
                    Confirm?
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => runAction('uninstall', false)}
                      className="h-7 md:h-6 px-2.5 md:px-2 rounded-md bg-red-500/25 text-xs md:text-[11px] font-medium text-red-200 hover:bg-red-500/35 cursor-pointer"
                    >
                      Yes
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmUninstall(false)}
                      className="h-7 md:h-6 px-2 md:px-1.5 rounded-md text-xs md:text-[11px] text-slate-300 hover:text-slate-100 cursor-pointer"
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
                aria-label="Restart app"
                disabled={busy !== null}
                onClick={() => runAction('restart')}
                className="h-11 md:h-9 flex items-center justify-center gap-1.5 text-slate-300 hover:bg-[#151e32] active:bg-[#1e293b] disabled:opacity-50 cursor-pointer"
              >
                <RotateCw
                  className={`h-4 w-4 md:h-3.5 md:w-3.5 ${busy === 'restart' ? 'animate-spin' : ''}`}
                />
              </button>
              <button
                type="button"
                title={isRunning ? 'Stop' : 'Start'}
                aria-label={isRunning ? 'Stop app' : 'Start app'}
                disabled={busy !== null}
                onClick={() => runAction(isRunning ? 'stop' : 'start')}
                className={`h-11 md:h-9 flex items-center justify-center hover:bg-[#151e32] active:bg-[#1e293b] disabled:opacity-50 cursor-pointer ${
                  isRunning ? 'text-emerald-400' : 'text-red-400'
                }`}
              >
                <Power className="h-4 w-4 md:h-3.5 md:w-3.5" />
              </button>
            </div>
          </div>,
          document.body,
        )}
    </div>
  )
}
