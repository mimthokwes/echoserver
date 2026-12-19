import { useState, type FormEvent } from 'react'
import { apiFetch, ApiError } from '../api/client'
import { DockraLogo } from '../components/DockraLogo'
import { Button, Input } from '../components/ui'

interface LoginPageProps {
  hostname: string
  ip: string
  onSuccess: () => void
}

export function LoginPage({ hostname, ip, onSuccess }: LoginPageProps) {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setSubmitting(true)
    try {
      await apiFetch('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ username, password }),
      })
      onSuccess()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Sign in failed')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="min-h-screen bg-[#090d16] flex items-center justify-center p-4">
      <div className="w-full max-w-sm rounded-2xl border border-[#24324a] bg-[#111827] p-7 shadow-2xl">
        <div className="flex flex-col items-center text-center mb-6">
          <DockraLogo size={42} className="mb-3.5" />
          <h1 className="text-lg font-semibold text-slate-50">
            Sign in to Dockra
          </h1>
          <p className="text-xs text-slate-400 mt-1 font-mono">
            {hostname} · {ip}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <Input
            id="login-username"
            label="Username"
            placeholder="username"
            autoComplete="username"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            required
          />
          <Input
            id="login-password"
            label="Password"
            type="password"
            placeholder="••••••••"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />

          {error && (
            <p className="text-xs text-red-400 bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2">
              {error}
            </p>
          )}

          <Button type="submit" disabled={submitting} className="w-full mt-1">
            {submitting ? 'Signing In...' : 'Sign In'}
          </Button>
        </form>
      </div>
    </div>
  )
}
