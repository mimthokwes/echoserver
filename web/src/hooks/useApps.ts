import { useCallback } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { apiFetch } from '../api/client'
import type { AppsListResponse } from '../types/app'

export function useApps() {
  const queryClient = useQueryClient()

  const { data: appsData = null } = useQuery({
    queryKey: ['apps'],
    queryFn: () => apiFetch<AppsListResponse>('/api/apps'),
    staleTime: 5_000,
  })

  const refreshApps = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: ['apps'] })
  }, [queryClient])

  return { appsData, refreshApps }
}
