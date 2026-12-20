import { useState, type FormEvent } from 'react'
import { apiFetch, ApiError } from '../api/client'
import { EchoServerLogo } from '../components/EchoServerLogo'
import { Button, Input } from '../components/ui'

interface RegisterPageProps {
  onSuccess: () => void
}

export function RegisterPage({ onSuccess }: RegisterPageProps) {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setSubmitting(true)
    try {
      await apiFetch('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          username,
          password,
          confirm_password: confirmPassword,
        }),
      })
      onSuccess()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to create account')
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
            <span className="md:hidden">Create Account</span>
            <span className="hidden md:inline">Create Admin Account</span>
          </h1>
          <p className="hidden md:block text-xs text-slate-400 mt-1">
            First-time setup · Single account only
          </p>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <Input
            id="register-username"
            label="Username"
            placeholder="admin"
            autoComplete="username"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            className="h-12 md:h-9 rounded-xl md:rounded-lg"
            required
          />
          <Input
            id="register-password"
            label="Password"
            type="password"
            placeholder="••••••••"
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="h-12 md:h-9 rounded-xl md:rounded-lg"
            required
          />
          <Input
            id="register-confirm"
            label="Confirm Password"
            type="password"
            placeholder="••••••••"
            autoComplete="new-password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            className="h-12 md:h-9 rounded-xl md:rounded-lg"
            required
          />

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
            {submitting ? 'Creating Account...' : 'Create Account'}
          </Button>
        </form>
      </div>
    </div>
  )
}
