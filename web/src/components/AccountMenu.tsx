import { useState, type FormEvent } from 'react'
import { Pencil, User } from 'lucide-react'
import { apiFetch, ApiError } from '../api/client'
import { Button, Input, Popover } from './ui'

interface AccountMenuProps {
  username: string
  onUsernameUpdated: (nextUsername: string) => void
  onLogout: () => void
}

export function AccountMenu({
  username,
  onUsernameUpdated,
  onLogout,
}: AccountMenuProps) {
  const [open, setOpen] = useState(false)
  const [editMode, setEditMode] = useState<'username' | 'password' | null>(null)
  const [usernameDraft, setUsernameDraft] = useState(username)
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [confirmLogout, setConfirmLogout] = useState(false)

  const initial = (username.trim()[0] ?? 'A').toUpperCase()

  async function handleSaveUsername(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setSaving(true)
    try {
      const res = await apiFetch<{ username: string }>('/api/auth/account', {
        method: 'PATCH',
        body: JSON.stringify({ username: usernameDraft }),
      })
      onUsernameUpdated(res.username)
      setEditMode(null)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to update username')
    } finally {
      setSaving(false)
    }
  }

  async function handleSavePassword(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setSaving(true)
    try {
      await apiFetch('/api/auth/account', {
        method: 'PATCH',
        body: JSON.stringify({
          current_password: currentPassword,
          new_password: newPassword,
        }),
      })
      setCurrentPassword('')
      setNewPassword('')
      setEditMode(null)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to update password')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Popover
      open={open}
      onClose={() => {
        setOpen(false)
        setEditMode(null)
        setError(null)
        setConfirmLogout(false)
      }}
      align="left"
      widthClass="w-72"
      anchor={
        <button
          type="button"
          title="Account"
          onClick={() => {
            setUsernameDraft(username)
            setOpen((v) => !v)
          }}
          className="h-9 w-9 rounded-lg border border-[#24324a] bg-[#111827] hover:bg-[#151e32] flex items-center justify-center text-blue-400 transition-colors cursor-pointer"
        >
          <User className="h-4 w-4" />
        </button>
      }
    >
      <div className="p-5 flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <span className="text-sm font-semibold text-slate-100">Account</span>
          <button
            type="button"
            onClick={() => {
              if (!confirmLogout) {
                setConfirmLogout(true)
                return
              }
              setConfirmLogout(false)
              setOpen(false)
              onLogout()
            }}
            className={`rounded-lg px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
              confirmLogout
                ? 'bg-red-500 text-white hover:bg-red-600'
                : 'bg-red-500/15 hover:bg-red-500/25 text-red-400'
            }`}
          >
            {confirmLogout ? 'Are you sure?' : 'Logout'}
          </button>
        </div>

        <div className="flex justify-center py-1">
          <div className="h-14 w-14 rounded-full bg-[#2563eb] flex items-center justify-center text-xl font-bold text-white shadow-lg">
            {initial}
          </div>
        </div>

        {editMode === null && (
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-[11px] text-slate-400">Username</div>
                <div className="text-xs font-semibold text-slate-100 mt-0.5">
                  {username}
                </div>
              </div>
              <button
                type="button"
                title="Edit username"
                onClick={() => {
                  setUsernameDraft(username)
                  setError(null)
                  setEditMode('username')
                }}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-[#151e32] cursor-pointer"
              >
                <Pencil className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="flex items-center justify-between">
              <div>
                <div className="text-[11px] text-slate-400">Password</div>
                <div className="text-xs font-semibold text-slate-100 mt-0.5 tracking-widest">
                  ••••••••
                </div>
              </div>
              <button
                type="button"
                title="Change password"
                onClick={() => {
                  setCurrentPassword('')
                  setNewPassword('')
                  setError(null)
                  setEditMode('password')
                }}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-[#151e32] cursor-pointer"
              >
                <Pencil className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}

        {editMode === 'username' && (
          <form onSubmit={handleSaveUsername} className="flex flex-col gap-3">
            <Input
              label="New Username"
              value={usernameDraft}
              onChange={(e) => setUsernameDraft(e.target.value)}
              required
            />
            {error && <p className="text-[11px] text-red-400">{error}</p>}
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setEditMode(null)}
              >
                Cancel
              </Button>
              <Button type="submit" size="sm" disabled={saving}>
                {saving ? 'Saving...' : 'Save'}
              </Button>
            </div>
          </form>
        )}

        {editMode === 'password' && (
          <form onSubmit={handleSavePassword} className="flex flex-col gap-3">
            <Input
              label="Current Password"
              type="password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              required
            />
            <Input
              label="New Password"
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              required
            />
            {error && <p className="text-[11px] text-red-400">{error}</p>}
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setEditMode(null)}
              >
                Cancel
              </Button>
              <Button type="submit" size="sm" disabled={saving}>
                {saving ? 'Saving...' : 'Save'}
              </Button>
            </div>
          </form>
        )}
      </div>
    </Popover>
  )
}
