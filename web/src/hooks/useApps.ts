import { useCallback, useEffect, useRef, useState } from 'react'
import { apiFetch } from '../api/client'
import type { AppsListResponse } from '../types/app'

const RESUME_REFRESH_COOLDOWN_MS = 5_000

export function useApps() {
  const [appsData, setAppsData] = useState<AppsListResponse | null>(null)
  const lastFetchRef = useRef(0)

  const refreshApps = useCallback(() => {
    lastFetchRef.current = Date.now()
    apiFetch<AppsListResponse>('/api/apps')
      .then(setAppsData)
      .catch(() => {})
  }, [])

  useEffect(() => {
    refreshApps()

    const handleResume = () => {
      if (document.visibilityState !== 'visible') return
      if (Date.now() - lastFetchRef.current >= RESUME_REFRESH_COOLDOWN_MS) {
        refreshApps()
      }
    }

    document.addEventListener('visibilitychange', handleResume)
    window.addEventListener('online', handleResume)
    return () => {
      document.removeEventListener('visibilitychange', handleResume)
      window.removeEventListener('online', handleResume)
    }
  }, [refreshApps])

  return { appsData, refreshApps }
}
