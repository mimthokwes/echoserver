import { useEffect, useState } from 'react'
import { DockraLogo } from './components/DockraLogo'
import { Badge } from './components/ui'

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
      <div className="rounded-2xl border border-[#24324a] bg-[#111827] px-8 py-6 max-w-md w-full shadow-2xl">
        <div className="flex items-center gap-3.5 mb-4">
          <DockraLogo size={40} />
          <div>
            <h1 className="text-lg font-semibold tracking-tight text-slate-50">Dockra</h1>
            <p className="text-xs text-slate-400">Docker &amp; App Server Hub</p>
          </div>
        </div>
        <div className="text-sm text-slate-300 border-t border-[#24324a] pt-4">
          {health ? (
            <div className="flex items-center justify-between">
              <Badge tone="success">Daemon Connected</Badge>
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
