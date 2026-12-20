import { useEffect, useState } from 'react'
import { apiFetch } from '../api/client'
import type { SystemStatus } from '../types/system'

export function useSystemStream() {
  const [sys, setSys] = useState<SystemStatus | null>(null)

  useEffect(() => {
    apiFetch<SystemStatus>('/api/system/status')
      .then(setSys)
      .catch(() => {})

    let disposed = false
    let ws: WebSocket | null = null
    const timer = window.setTimeout(() => {
      if (disposed) return
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
      ws = new WebSocket(`${proto}//${window.location.host}/ws/system`)
      ws.onmessage = (evt) => {
        try {
          setSys(JSON.parse(evt.data))
        } catch {
          // ignore invalid json
        }
      }
    }, 60)

    return () => {
      disposed = true
      window.clearTimeout(timer)
      ws?.close()
    }
  }, [])

  return sys
}
