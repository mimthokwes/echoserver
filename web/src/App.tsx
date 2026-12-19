import { useCallback, useEffect, useState } from 'react'
import { apiFetch, type AuthStatus } from './api/client'
import { DockraLogo } from './components/DockraLogo'
import { Badge, Button } from './components/ui'
import { LoginPage } from './pages/LoginPage'
import { RegisterPage } from './pages/RegisterPage'

export default function App() {
  const [auth, setAuth] = useState<AuthStatus | null>(null)
  const [loading, setLoading] = useState(true)

  const refreshAuth = useCallback(async () => {
    try {
      const status = await apiFetch<AuthStatus>('/api/auth/status')
      setAuth(status)
    } catch {
      setAuth(null)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    refreshAuth()
  }, [refreshAuth])

  async function handleLogout() {
    await apiFetch('/api/auth/logout', { method: 'POST' })
    await refreshAuth()
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-[#090d16] flex items-center justify-center">
        <DockraLogo size={42} className="animate-pulse" />
      </div>
    )
  }

  if (!auth) {
    return (
      <div className="min-h-screen bg-[#090d16] text-slate-300 flex items-center justify-center p-6">
        <div className="rounded-2xl border border-[#24324a] bg-[#111827] px-6 py-5 text-center">
          <p className="text-sm font-medium text-red-400">
            Unable to connect to dockrad daemon
          </p>
          <Button variant="secondary" size="sm" className="mt-3" onClick={refreshAuth}>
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
    <div className="min-h-screen bg-[#090d16] text-slate-100 flex items-center justify-center p-6">
      <div className="rounded-2xl border border-[#24324a] bg-[#111827] px-8 py-6 max-w-md w-full shadow-2xl">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-3">
            <DockraLogo size={36} />
            <div>
              <h1 className="text-base font-semibold text-slate-50">Dockra</h1>
              <p className="text-xs text-slate-400 font-mono">
                {auth.hostname} · {auth.ip}
              </p>
            </div>
          </div>
          <Button variant="danger" size="sm" onClick={handleLogout}>
            Logout
          </Button>
        </div>
        <div className="text-sm text-slate-300 border-t border-[#24324a] pt-4 flex items-center justify-between">
          <span>Signed in as <strong>{auth.username}</strong></span>
          <Badge tone="success">Authenticated</Badge>
        </div>
      </div>
    </div>
  )
}
