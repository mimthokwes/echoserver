import { useEffect, useMemo, useState } from 'react'
import { X } from 'lucide-react'
import { Badge, Modal } from './ui'

interface ContainerStatRow {
  id: string
  name: string
  cpu_percent: number
  mem_usage: number
  mem_limit: number
  mem_percent: number
  net_rx: number
  net_tx: number
  block_read: number
  block_write: number
  pids: number
}

interface DockerLiveStatsModalProps {
  open: boolean
  onClose: () => void
}

function fmtBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes}B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)}kB`
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)}MB`
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)}GB`
}

function fmtMiB(bytes: number): string {
  return `${(bytes / (1024 * 1024)).toFixed(1)} MiB`
}

export function DockerLiveStatsModal({
  open,
  onClose,
}: DockerLiveStatsModalProps) {
  const [rows, setRows] = useState<ContainerStatRow[]>([])
  const [filter, setFilter] = useState('')
  const [sortBy, setSortBy] = useState<'mem' | 'cpu' | 'name'>('mem')

  useEffect(() => {
    if (!open) return
    let disposed = false
    let ws: WebSocket | null = null
    const timer = window.setTimeout(() => {
      if (disposed) return
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
      ws = new WebSocket(`${proto}//${window.location.host}/ws/docker/stats`)
      ws.onmessage = (evt) => {
        try {
          setRows(JSON.parse(evt.data))
        } catch {
          // ignore invalid json
        }
      }
    }, 60)

    return () => {
      disposed = true
      window.clearTimeout(timer)
      ws?.close()
    }
  }, [open])

  const visibleRows = useMemo(() => {
    const q = filter.trim().toLowerCase()
    const filtered = q
      ? rows.filter((r) => r.name.toLowerCase().includes(q))
      : [...rows]

    filtered.sort((a, b) => {
      if (sortBy === 'mem') return b.mem_percent - a.mem_percent
      if (sortBy === 'cpu') return b.cpu_percent - a.cpu_percent
      return a.name.localeCompare(b.name)
    })
    return filtered
  }, [rows, filter, sortBy])

  function memColor(pct: number): string {
    if (pct >= 90) return 'text-red-400'
    if (pct >= 60) return 'text-amber-400'
    return 'text-emerald-400'
  }

  return (
    <Modal open={open} onClose={onClose} maxWidthClass="max-w-5xl">
      <div className="p-6 flex flex-col gap-4 max-h-[85vh]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <h3 className="text-base font-semibold text-slate-50">
              Docker Live Stats
            </h3>
            <Badge tone="success">{rows.length} Containers</Badge>
          </div>

          <div className="flex items-center gap-2">
            <input
              type="text"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              placeholder="Filter container..."
              className="h-8 w-44 rounded-lg border border-[#24324a] bg-[#0b1120] px-3 text-xs text-slate-100 placeholder:text-slate-500 focus:border-[#2563eb] focus:outline-none"
            />
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as 'mem' | 'cpu' | 'name')}
              className="h-8 rounded-lg border border-[#24324a] bg-[#0b1120] px-2.5 text-xs text-slate-200 focus:border-[#2563eb] focus:outline-none"
            >
              <option value="mem">Sort: MEM % ↓</option>
              <option value="cpu">Sort: CPU % ↓</option>
              <option value="name">Sort: Name ↑</option>
            </select>
            <button
              type="button"
              onClick={onClose}
              className="h-8 w-8 rounded-lg border border-[#24324a] bg-[#111827] hover:bg-[#1e293b] flex items-center justify-center text-slate-400 hover:text-slate-200 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="overflow-auto flex-1">
          <div className="min-w-[760px]">
            <div className="grid grid-cols-[1.4fr_0.7fr_1.4fr_0.7fr_1.2fr_1.2fr_0.5fr] gap-3 px-4 py-2 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              <span>NAME</span>
              <span>CPU %</span>
              <span>MEM USAGE / LIMIT</span>
              <span>MEM %</span>
              <span>NET I/O</span>
              <span>BLOCK I/O</span>
              <span>PIDS</span>
            </div>

            <div className="flex flex-col gap-2">
              {visibleRows.length === 0 ? (
                <div className="rounded-xl border border-[#1e293b] bg-[#0b1120]/60 px-4 py-8 text-center text-xs text-slate-500">
                  No running containers found.
                </div>
              ) : (
                visibleRows.map((r) => (
                  <div
                    key={r.id}
                    className="grid grid-cols-[1.4fr_0.7fr_1.4fr_0.7fr_1.2fr_1.2fr_0.5fr] gap-3 items-center rounded-xl border border-[#1e293b] bg-[#0b1120]/80 px-4 py-2.5 text-xs font-mono"
                  >
                    <span className="font-sans font-medium text-slate-100 truncate">
                      {r.name}
                    </span>
                    <span className="text-slate-300">
                      {r.cpu_percent.toFixed(2)}%
                    </span>
                    <span className="text-slate-300">
                      {fmtMiB(r.mem_usage)} / {fmtMiB(r.mem_limit)}
                    </span>
                    <span className={`font-semibold ${memColor(r.mem_percent)}`}>
                      {r.mem_percent.toFixed(2)}%
                    </span>
                    <span className="text-slate-400">
                      {fmtBytes(r.net_rx)} / {fmtBytes(r.net_tx)}
                    </span>
                    <span className="text-slate-400">
                      {fmtBytes(r.block_read)} / {fmtBytes(r.block_write)}
                    </span>
                    <span className="text-slate-300">{r.pids}</span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </Modal>
  )
}
