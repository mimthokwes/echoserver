import { useState } from 'react'
import { ArrowRight, ArrowUp, RefreshCw, X } from 'lucide-react'
import { apiFetch, ApiError } from '../api/client'
import { Button, Modal } from './ui'

export interface UpdateCheckResult {
  current_version: string
  latest_version: string
  up_to_date: boolean
  release_url?: string
}

interface UpdateModalProps {
  info: UpdateCheckResult | null
  onClose: () => void
}

export function UpdateModal({ info, onClose }: UpdateModalProps) {
  const [updating, setUpdating] = useState(false)
  const [statusText, setStatusText] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  if (!info || info.up_to_date) return null

  async function handleApplyUpdate() {
    setUpdating(true)
    setError(null)
    setStatusText('Downloading latest binary from GitHub...')
    try {
      await apiFetch('/api/system/apply-update', { method: 'POST' })
      setStatusText('Restarting EchoServer service...')

      const startedAt = Date.now()
      const poll = window.setInterval(async () => {
        if (Date.now() - startedAt > 60_000) {
          window.clearInterval(poll)
          setUpdating(false)
          setError('Restart timed out. Please refresh manually.')
          return
        }
        try {
          const res = await fetch('/api/health', { cache: 'no-store' })
          if (res.ok) {
            window.clearInterval(poll)
            window.location.reload()
          }
        } catch {
          // still restarting
        }
      }, 2000)
    } catch (err) {
      setUpdating(false)
      setStatusText(null)
      setError(err instanceof ApiError ? err.message : 'Update failed')
    }
  }

  return (
    <Modal open={true} onClose={updating ? () => {} : onClose} maxWidthClass="max-w-md">
      <div className="p-5 md:p-6 flex flex-col gap-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl bg-[#2563eb]/15 border border-[#2563eb]/30 flex items-center justify-center text-blue-400">
              <ArrowUp className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-slate-50">
                Update Available
              </h3>
              <p className="text-xs text-slate-400">
                A new EchoServer release is ready
              </p>
            </div>
          </div>
          {!updating && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="h-9 w-9 rounded-xl border border-[#24324a] bg-[#111827] hover:bg-[#1e293b] flex items-center justify-center text-slate-400 hover:text-slate-200 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <div className="rounded-xl border border-[#24324a] bg-[#151e32] p-4 flex items-center justify-between gap-3">
          <div>
            <div className="text-[10px] font-mono font-semibold text-slate-400 uppercase">
              Current
            </div>
            <div className="text-sm font-mono font-semibold text-slate-200 mt-0.5">
              v{info.current_version}
            </div>
          </div>
          <ArrowRight className="h-4 w-4 text-slate-500 shrink-0" />
          <div className="text-right">
            <div className="text-[10px] font-mono font-semibold text-emerald-400 uppercase">
              New Version
            </div>
            <div className="text-sm font-mono font-bold text-emerald-300 mt-0.5">
              v{info.latest_version}
            </div>
          </div>
        </div>

        {statusText && (
          <div className="rounded-xl border border-blue-500/20 bg-blue-500/10 px-3.5 py-2.5 text-xs text-blue-300 flex items-center gap-2">
            <RefreshCw className="h-3.5 w-3.5 animate-spin shrink-0" />
            <span>{statusText}</span>
          </div>
        )}

        {error && (
          <div className="rounded-xl border border-red-500/20 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-300">
            {error}
          </div>
        )}

        <div className="flex items-center justify-end gap-2 pt-1">
          <Button
            variant="ghost"
            disabled={updating}
            onClick={onClose}
            className="h-11 md:h-9 px-4 rounded-xl md:rounded-lg text-slate-400 hover:text-slate-200 hover:bg-transparent"
          >
            Later
          </Button>
          <Button
            disabled={updating}
            onClick={handleApplyUpdate}
            className="h-11 md:h-9 px-4 rounded-xl md:rounded-lg"
          >
            {updating ? 'Updating...' : `Update to v${info.latest_version}`}
          </Button>
        </div>
      </div>
    </Modal>
  )
}
