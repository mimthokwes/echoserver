import { useEffect, useMemo, useState } from 'react'
import { ArrowLeft, ArrowUpDown, Pause, Play, Search, X } from 'lucide-react'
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
  const [sortBy, setSortBy] = useState<'mem' | 'cpu' | 'name'>('name')
  const [statusSeg, setStatusSeg] = useState<'all' | 'high' | 'normal'>('all')
  const [paused, setPaused] = useState(false)

  useEffect(() => {
    if (!open) return
    let disposed = false
    let ws: WebSocket | null = null
    const timer = window.setTimeout(() => {
      if (disposed) return
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
      ws = new WebSocket(`${proto}//${window.location.host}/ws/docker/stats`)
      ws.onmessage = (evt) => {
        if (paused) return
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
  }, [open, paused])

  const highCount = useMemo(
    () => rows.filter((r) => r.cpu_percent >= 15 || r.mem_percent >= 60).length,
    [rows],
  )

  const visibleRows = useMemo(() => {
    const q = filter.trim().toLowerCase()
    let filtered = q
      ? rows.filter((r) => r.name.toLowerCase().includes(q))
      : [...rows]

    if (statusSeg === 'high') {
      filtered = filtered.filter(
        (r) => r.cpu_percent >= 15 || r.mem_percent >= 60,
      )
    } else if (statusSeg === 'normal') {
      filtered = filtered.filter(
        (r) => r.cpu_percent < 15 && r.mem_percent < 60,
      )
    }

    filtered.sort((a, b) => {
      if (sortBy === 'mem') return b.mem_percent - a.mem_percent
      if (sortBy === 'cpu') return b.cpu_percent - a.cpu_percent
      return a.name.localeCompare(b.name)
    })
    return filtered
  }, [rows, filter, sortBy, statusSeg])

  function cycleSort() {
    setSortBy((prev) => (prev === 'cpu' ? 'mem' : prev === 'mem' ? 'name' : 'cpu'))
  }

  const sortLabel = sortBy === 'cpu' ? 'CPU' : sortBy === 'mem' ? 'Memory' : 'Name'

  function memColor(pct: number): string {
    if (pct >= 90) return 'text-red-400'
    if (pct >= 60) return 'text-amber-400'
    return 'text-emerald-400'
  }

  return (
    <Modal open={open} onClose={onClose} maxWidthClass="max-w-5xl" mobileFullScreen>
      <div className="h-full md:h-auto md:max-h-[85vh] flex flex-col bg-[#090d16] md:bg-transparent">
        {/* Mobile Header */}
        <div className="md:hidden shrink-0 h-15 px-4 border-b border-[#24324a] bg-[#0f172a] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={onClose}
              aria-label="Back"
              className="h-11 w-11 shrink-0 rounded-xl border border-[#24324a] bg-[#151e32] flex items-center justify-center text-slate-200 cursor-pointer"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-slate-50 truncate">
                Docker Live Stats
              </h3>
              <p className="text-[11px] font-mono text-emerald-300 truncate">
                {rows.length} containers · {paused ? 'Paused' : 'Live 2s'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setPaused((p) => !p)}
            aria-label={paused ? 'Resume stream' : 'Pause stream'}
            className="h-11 w-11 shrink-0 rounded-xl border border-[#24324a] bg-[#151e32] flex items-center justify-center text-slate-200 cursor-pointer"
          >
            {paused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
          </button>
        </div>

        {/* Mobile Controls */}
        <div className="md:hidden shrink-0 px-4 pt-3 pb-2 flex flex-col gap-2.5">
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
                placeholder="Filter container..."
                className="h-11 w-full rounded-xl border border-[#24324a] bg-[#111827] pl-10 pr-3 text-sm text-slate-100 placeholder:text-slate-500 focus:border-[#2563eb] focus:outline-none"
              />
            </div>
            <button
              type="button"
              onClick={cycleSort}
              aria-label={`Sort by ${sortLabel}`}
              className="h-11 px-3.5 shrink-0 rounded-xl border border-[#24324a] bg-[#151e32] text-xs font-semibold text-blue-400 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowUpDown className="h-3.5 w-3.5" />
              {sortLabel}
            </button>
          </div>

          <div className="h-11 rounded-xl border border-[#24324a] bg-[#111827] p-1 grid grid-cols-3 gap-1">
            <button
              type="button"
              onClick={() => setStatusSeg('all')}
              className={`rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                statusSeg === 'all'
                  ? 'bg-[#1e293b] text-slate-50'
                  : 'text-slate-400'
              }`}
            >
              All ({rows.length})
            </button>
            <button
              type="button"
              onClick={() => setStatusSeg('high')}
              className={`rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                statusSeg === 'high'
                  ? 'bg-[#1e293b] text-slate-50'
                  : 'text-slate-400'
              }`}
            >
              High ({highCount})
            </button>
            <button
              type="button"
              onClick={() => setStatusSeg('normal')}
              className={`rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                statusSeg === 'normal'
                  ? 'bg-[#1e293b] text-slate-50'
                  : 'text-slate-400'
              }`}
            >
              Normal ({Math.max(0, rows.length - highCount)})
            </button>
          </div>
        </div>

        {/* Desktop Header */}
        <div className="hidden md:flex p-6 pb-0 flex-wrap items-center justify-between gap-3">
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

        {/* Scroll Body */}
        <div className="flex-1 overflow-auto p-4 md:p-6 pt-2 md:pt-4">
          {/* Mobile Stat Cards */}
          <div className="md:hidden flex flex-col gap-3 pb-4">
            {visibleRows.length === 0 ? (
              <div className="rounded-xl border border-[#24324a] bg-[#151e32]/60 px-4 py-8 text-center text-xs text-slate-400">
                No matching containers found.
              </div>
            ) : (
              visibleRows.map((r) => {
                const isHigh = r.cpu_percent >= 15 || r.mem_percent >= 60
                return (
                  <div
                    key={r.id}
                    className="rounded-2xl border border-[#24324a] bg-[#151e32] p-3.5 flex flex-col gap-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-slate-100 truncate">
                        {r.name}
                      </span>
                      <span
                        className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                          isHigh
                            ? 'bg-amber-500/15 text-amber-300'
                            : 'bg-emerald-500/15 text-emerald-300'
                        }`}
                      >
                        {isHigh ? 'High Load' : 'Running'}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <div className="text-[10px] font-mono font-semibold text-slate-400">
                          CPU
                        </div>
                        <div
                          className={`text-sm font-mono font-bold ${
                            r.cpu_percent >= 15 ? 'text-amber-300' : 'text-blue-400'
                          }`}
                        >
                          {r.cpu_percent.toFixed(1)}%
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] font-mono font-semibold text-slate-400">
                          MEMORY
                        </div>
                        <div className="text-sm font-mono font-bold text-slate-100">
                          {fmtMiB(r.mem_usage)}
                        </div>
                      </div>
                    </div>

                    <div className="pt-2 border-t border-[#24324a] grid grid-cols-2 gap-3">
                      <div>
                        <div className="text-[10px] font-mono font-semibold text-slate-400">
                          NET I/O
                        </div>
                        <div className="text-xs font-mono text-slate-300">
                          {fmtBytes(r.net_rx)} / {fmtBytes(r.net_tx)}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] font-mono font-semibold text-slate-400">
                          BLOCK I/O
                        </div>
                        <div className="text-xs font-mono text-slate-300">
                          {fmtBytes(r.block_read)} / {fmtBytes(r.block_write)}
                        </div>
                      </div>
                    </div>
                  </div>
                )
              })
            )}
          </div>

          {/* Desktop Table */}
          <div className="hidden md:block min-w-[760px]">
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
