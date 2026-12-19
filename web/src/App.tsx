import { useEffect, useState } from 'react'

interface HealthStatus {
  status: string
  version: string
  arch: string
}

export default function App() {
  const [health, setHealth] = useState<HealthStatus | null>(null)

  useEffect(() => {
    fetch('/api/health')
      .then((res) => res.json())
      .then(setHealth)
      .catch(() => setHealth(null))
  }, [])

  return (
    <div className="min-h-screen bg-[#090d16] text-slate-100 flex items-center justify-center p-6">
      <div className="rounded-2xl border border-slate-800/80 bg-[#111827]/80 px-8 py-6 max-w-md w-full shadow-2xl">
        <div className="flex items-center gap-3 mb-4">
          <div className="h-9 w-9 rounded-lg bg-blue-600 flex items-center justify-center font-bold text-white">
            D
          </div>
          <div>
            <h1 className="text-lg font-semibold tracking-tight">Dockra</h1>
            <p className="text-xs text-slate-400">Home Server &amp; Docker Dashboard</p>
          </div>
        </div>
        <div className="text-sm text-slate-300 border-t border-slate-800 pt-4">
          {health ? (
            <div className="flex items-center justify-between">
              <span className="text-emerald-400 font-medium">Daemon Connected</span>
              <span className="text-xs text-slate-400 font-mono">
                v{health.version} · {health.arch}
              </span>
            </div>
          ) : (
            <span className="text-slate-400">Connecting to dockrad...</span>
          )}
        </div>
      </div>
    </div>
  )
}
