import { useEffect, type ReactNode } from 'react'

interface ModalProps {
  open: boolean
  onClose: () => void
  children: ReactNode
  maxWidthClass?: string
  mobileFullScreen?: boolean
}

export function Modal({
  open,
  onClose,
  children,
  maxWidthClass = 'max-w-4xl',
  mobileFullScreen = false,
}: ModalProps) {
  useEffect(() => {
    if (!open) return
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [open, onClose])

  if (!open) return null

  return (
    <div
      className={`fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm ${
        mobileFullScreen ? 'p-0 md:p-4' : 'p-4'
      }`}
      onClick={onClose}
    >
      <div
        className={`w-full ${maxWidthClass} border-[#24324a] bg-[#0f172a] shadow-2xl overflow-hidden ${
          mobileFullScreen
            ? 'h-full md:h-auto rounded-none md:rounded-2xl border-0 md:border'
            : 'rounded-2xl border'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        {children}
      </div>
    </div>
  )
}
