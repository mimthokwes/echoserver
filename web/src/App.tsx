import { useCallback } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { apiFetch, type AuthStatus } from './api/client'
import { EchoServerLogo } from './components/EchoServerLogo'
import { Button } from './components/ui'
import { DashboardPage } from './pages/DashboardPage'
import { LoginPage } from './pages/LoginPage'
import { RegisterPage } from './pages/RegisterPage'

export default function App() {
  const queryClient = useQueryClient()

  const {
    data: auth,
    isLoading: loading,
    refetch,
  } = useQuery({
    queryKey: ['auth-status'],
    queryFn: () => apiFetch<AuthStatus>('/api/auth/status'),
    staleTime: 30_000,
  })

  const refreshAuth = useCallback(async () => {
    await queryClient.invalidateQueries({ queryKey: ['auth-status'] })
    await refetch()
  }, [queryClient, refetch])

  async function handleLogout() {
    await apiFetch('/api/auth/logout', { method: 'POST' })
    queryClient.clear()
    await refetch()
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-[#090d16] flex items-center justify-center">
        <EchoServerLogo size={42} className="animate-pulse" />
      </div>
    )
  }

  if (!auth) {
    return (
      <div className="min-h-screen bg-[#090d16] text-slate-300 flex items-center justify-center p-6">
        <div className="rounded-2xl border border-[#24324a] bg-[#111827] px-6 py-5 text-center">
          <p className="text-sm font-medium text-red-400">
            Unable to connect to EchoServer daemon
          </p>
          <Button variant="secondary" size="sm" className="mt-3" onClick={() => refetch()}>
            Retry
          </Button>
        </div>
      </div>
    )
  }

  if (!auth.initialized) {
    return <RegisterPage onSuccess={refreshAuth} />
  }

  if (!auth.authenticated) {
    return (
      <LoginPage
        hostname={auth.hostname}
        ip={auth.ip}
        onSuccess={refreshAuth}
      />
    )
  }

  return (
    <DashboardPage
      hostname={auth.hostname}
      ip={auth.ip}
      username={auth.username ?? 'admin'}
      onUsernameUpdated={(next) =>
        queryClient.setQueryData<AuthStatus>(['auth-status'], (prev) =>
          prev ? { ...prev, username: next } : prev,
        )
      }
      onLogout={handleLogout}
    />
  )
}
