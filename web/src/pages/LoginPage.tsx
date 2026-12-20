import { useState, type FormEvent } from 'react'
import { Eye, EyeOff } from 'lucide-react'
import { apiFetch, ApiError } from '../api/client'
import { EchoServerLogo } from '../components/EchoServerLogo'
import { Button, Input } from '../components/ui'

interface LoginPageProps {
  hostname: string
  ip: string
  onSuccess: () => void
}

export function LoginPage({ hostname, ip, onSuccess }: LoginPageProps) {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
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
      <div className="w-full max-w-sm rounded-2xl border border-[#24324a] bg-[#111827] p-5 md:p-7 shadow-2xl">
        <div className="flex flex-col items-center text-center mb-6">
          <EchoServerLogo size={48} className="mb-3.5" />
          <h1 className="text-lg font-semibold text-slate-50">
            Sign in to EchoServer
          </h1>
          <p className="hidden md:block text-xs text-slate-400 mt-1 font-mono">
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
            className="h-12 md:h-9 rounded-xl md:rounded-lg"
            required
          />

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="login-password"
              className="text-xs font-medium text-slate-400"
            >
              Password
            </label>
            <div className="relative flex items-center">
              <input
                id="login-password"
                type={showPassword ? 'text' : 'password'}
                placeholder="••••••••"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                className="h-12 md:h-9 w-full rounded-xl md:rounded-lg border border-[#24324a] bg-[#0b1120] pl-3 pr-12 text-sm text-slate-100 placeholder:text-slate-500 focus:border-[#2563eb] focus:outline-none transition-colors"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-0.5 h-11 w-11 md:h-8 md:w-8 flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-200 transition-colors cursor-pointer"
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Eye className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>

          {error && (
            <p className="text-xs text-red-400 bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2">
              {error}
            </p>
          )}

          <Button
            type="submit"
            disabled={submitting}
            className="w-full mt-1 h-12 md:h-9 rounded-xl md:rounded-lg"
          >
            {submitting ? 'Signing In...' : 'Sign In'}
          </Button>
        </form>
      </div>
    </div>
  )
}
