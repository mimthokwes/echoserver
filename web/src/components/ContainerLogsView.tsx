import { useEffect, useRef, useState } from 'react'
import { Download, Pause, Play, Trash2 } from 'lucide-react'

interface ContainerLogsViewProps {
  containerId: string | null
  serviceName: string
}

export function ContainerLogsView({
  containerId,
  serviceName,
}: ContainerLogsViewProps) {
  const [lines, setLines] = useState<string[]>([])
  const [paused, setPaused] = useState(false)
  const pausedRef = useRef(false)
  const logBoxRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    pausedRef.current = paused
  }, [paused])

  useEffect(() => {
    setLines([])
    if (!containerId) return

    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
    const ws = new WebSocket(
      `${proto}//${window.location.host}/ws/containers/${encodeURIComponent(containerId)}/logs`,
    )

    let pending: string[] = []
    const flushTimer = window.setInterval(() => {
      if (pausedRef.current || pending.length === 0) return
      const batch = pending
      pending = []
      setLines((prev) => {
        const next = prev.length + batch.length > 1000
          ? prev.concat(batch).slice(-1000)
          : prev.concat(batch)
        return next
      })
    }, 100)

    ws.onmessage = (evt) => {
      if (pausedRef.current) return
      const text = String(evt.data)
      const parts = text.split('\n').filter(Boolean)
      if (parts.length > 0) {
        pending.push(...parts)
        if (pending.length > 1000) {
          pending = pending.slice(-1000)
        }
      }
    }

    return () => {
      window.clearInterval(flushTimer)
      ws.close()
    }
  }, [containerId])

  useEffect(() => {
    if (!paused && logBoxRef.current) {
      logBoxRef.current.scrollTop = logBoxRef.current.scrollHeight
    }
  }, [lines, paused])

  function handleDownload() {
    const blob = new Blob([lines.join('\n')], { type: 'text/plain' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${serviceName}-logs.txt`
    a.click()
    URL.revokeObjectURL(url)
  }

  if (!containerId) {
    return (
      <div className="rounded-xl border border-[#24324a] bg-[#05080f] p-4 text-xs text-slate-400 font-mono">
        Container is not created or running yet.
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-end gap-2">
        <button
          type="button"
          onClick={() => setPaused((p) => !p)}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#24324a] bg-[#0b1120] hover:bg-[#151e32] text-[11px] text-slate-300 cursor-pointer"
        >
          {paused ? <Play className="h-3 w-3" /> : <Pause className="h-3 w-3" />}
          {paused ? 'Resume' : 'Pause'}
        </button>
        <button
          type="button"
          onClick={() => setLines([])}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#24324a] bg-[#0b1120] hover:bg-[#151e32] text-[11px] text-slate-300 cursor-pointer"
        >
          <Trash2 className="h-3 w-3" />
          Clear
        </button>
        <button
          type="button"
          onClick={handleDownload}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#24324a] bg-[#0b1120] hover:bg-[#151e32] text-[11px] text-slate-300 cursor-pointer"
        >
          <Download className="h-3 w-3" />
          Download
        </button>
      </div>

      <div
        ref={logBoxRef}
        className="h-80 overflow-auto rounded-xl border border-[#24324a] bg-[#05080f] p-4 font-mono text-[11px] leading-relaxed text-slate-300"
      >
        {lines.length === 0 ? (
          <span className="text-slate-500">Waiting for logs...</span>
        ) : (
          <div className="min-w-max">
            {lines.map((line, idx) => (
              <div key={idx} className="whitespace-pre">
                <span className="text-emerald-400">{serviceName}</span>
                <span className="text-slate-600"> | </span>
                <span>{line}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
