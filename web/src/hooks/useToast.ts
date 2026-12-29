import { useCallback, useEffect, useRef, useState } from 'react'

export type ToastType = 'success' | 'error' | 'info'

export interface ToastItem {
  id: number
  type: ToastType
  message: string
  closing?: boolean
}

const EXIT_ANIMATION_MS = 280

export function useToast() {
  const [items, setItems] = useState<ToastItem[]>([])
  const nextIdRef = useRef(1)
  const timersRef = useRef<Map<number, number>>(new Map())

  const removeNow = useCallback((id: number) => {
    const timer = timersRef.current.get(id)
    if (timer !== undefined) {
      window.clearTimeout(timer)
      timersRef.current.delete(id)
    }
    setItems((prev) => prev.filter((t) => t.id !== id))
  }, [])

  const dismiss = useCallback(
    (id: number) => {
      const autoTimer = timersRef.current.get(id)
      if (autoTimer !== undefined) {
        window.clearTimeout(autoTimer)
        timersRef.current.delete(id)
      }

      setItems((prev) =>
        prev.map((t) => (t.id === id ? { ...t, closing: true } : t)),
      )

      const exitTimer = window.setTimeout(() => {
        removeNow(id)
      }, EXIT_ANIMATION_MS)
      timersRef.current.set(id, exitTimer)
    },
    [removeNow],
  )

  const show = useCallback(
    (message: string, type: ToastType = 'info', duration = 3500) => {
      const id = nextIdRef.current++
      setItems((prev) => [{ id, type, message }, ...prev])
      const timer = window.setTimeout(() => {
        dismiss(id)
      }, duration)
      timersRef.current.set(id, timer)
    },
    [dismiss],
  )

  const success = useCallback(
    (message: string) => show(message, 'success', 3500),
    [show],
  )

  const error = useCallback(
    (message: string) => show(message, 'error', 4500),
    [show],
  )

  useEffect(() => {
    const timers = timersRef.current
    return () => {
      timers.forEach((timer) => window.clearTimeout(timer))
      timers.clear()
    }
  }, [])

  return { items, show, success, error, dismiss }
}
