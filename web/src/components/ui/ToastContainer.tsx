import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react'
import type { ToastItem } from '../../hooks/useToast'

interface ToastContainerProps {
  items: ToastItem[]
  onDismiss: (id: number) => void
}

export function ToastContainer({ items, onDismiss }: ToastContainerProps) {
  if (items.length === 0) return null

  return (
    <div className="fixed top-3 right-3 z-50 flex max-w-[calc(100vw-1.5rem)] flex-col items-end gap-2 pointer-events-none sm:top-4 sm:right-4 sm:max-w-sm">
      {items.map((item) => (
        <div
          key={item.id}
          role="status"
          className={`pointer-events-auto flex w-fit max-w-full min-w-0 items-center gap-2 rounded-xl border border-[#24324a] bg-[#151e32]/95 glass-blur px-3 py-2 text-xs text-slate-100 shadow-2xl sm:gap-2.5 sm:px-3.5 sm:py-2.5 sm:text-sm ${
            item.closing ? 'animate-toast-out' : 'animate-toast-in'
          }`}
        >
          {item.type === 'success' && (
            <CheckCircle2
              className="h-4 w-4 shrink-0 text-emerald-400"
              strokeWidth={1.75}
              aria-hidden="true"
            />
          )}
          {item.type === 'error' && (
            <AlertCircle
              className="h-4 w-4 shrink-0 text-red-400"
              strokeWidth={1.75}
              aria-hidden="true"
            />
          )}
          {item.type === 'info' && (
            <Info
              className="h-4 w-4 shrink-0 text-blue-400"
              strokeWidth={1.75}
              aria-hidden="true"
            />
          )}

          <span className="min-w-0 break-words leading-snug">{item.message}</span>

          <button
            type="button"
            onClick={() => onDismiss(item.id)}
            className="shrink-0 rounded p-0.5 text-slate-400 hover:bg-[#1e293b] hover:text-slate-100 transition-colors cursor-pointer"
            aria-label="Close notification"
          >
            <X className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>
      ))}
    </div>
  )
}
