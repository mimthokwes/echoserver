import { useCallback, useEffect, useState } from 'react'
import { apiFetch } from '../api/client'
import type { AppsListResponse } from '../types/app'

export function useApps() {
  const [appsData, setAppsData] = useState<AppsListResponse | null>(null)

  const refreshApps = useCallback(() => {
    apiFetch<AppsListResponse>('/api/apps')
      .then(setAppsData)
      .catch(() => {})
  }, [])

  useEffect(() => {
    refreshApps()
  }, [refreshApps])

  return { appsData, refreshApps }
}
