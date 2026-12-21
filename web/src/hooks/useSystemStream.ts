import { useEffect, useState } from 'react'
import { apiFetch } from '../api/client'
import type { SystemStatus } from '../types/system'
import { connectResilientWebSocket } from '../utils/resilientWebSocket'

export function useSystemStream() {
  const [sys, setSys] = useState<SystemStatus | null>(null)

  useEffect(() => {
    const fetchSnapshot = () => {
      apiFetch<SystemStatus>('/api/system/status')
        .then(setSys)
        .catch(() => {})
    }

    fetchSnapshot()

    return connectResilientWebSocket({
      path: '/ws/system',
      onResume: fetchSnapshot,
      onMessage: (data) => {
        try {
          setSys(JSON.parse(data))
        } catch {
          // ignore invalid json
        }
      },
    })
  }, [])

  return sys
}
