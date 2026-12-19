import { useEffect, useRef } from 'react'
import { Terminal } from '@xterm/xterm'
import { FitAddon } from '@xterm/addon-fit'
import '@xterm/xterm/css/xterm.css'

interface ContainerShellViewProps {
  containerId: string | null
}

export function ContainerShellView({ containerId }: ContainerShellViewProps) {
  const hostRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!containerId || !hostRef.current) return

    const term = new Terminal({
      cursorBlink: true,
      fontSize: 12,
      fontFamily: 'JetBrains Mono, ui-monospace, SFMono-Regular, Menlo, monospace',
      theme: {
        background: '#05080f',
        foreground: '#e2e8f0',
        cursor: '#3b82f6',
      },
    })
    const fitAddon = new FitAddon()
    term.loadAddon(fitAddon)
    term.open(hostRef.current)
    fitAddon.fit()

    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
    const ws = new WebSocket(
      `${proto}//${window.location.host}/ws/containers/${encodeURIComponent(containerId)}/exec`,
    )

    ws.onopen = () => {
      ws.send(
        JSON.stringify({
          type: 'resize',
          cols: term.cols,
          rows: term.rows,
        }),
      )
    }

    ws.onmessage = (evt) => {
      term.write(String(evt.data))
    }

    ws.onclose = () => {
      term.writeln('\r\n\x1b[33m[session closed]\x1b[0m')
    }

    const onDataDisp = term.onData((data) => {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(data)
      }
    })

    const onResize = () => {
      fitAddon.fit()
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(
          JSON.stringify({
            type: 'resize',
            cols: term.cols,
            rows: term.rows,
          }),
        )
      }
    }
    window.addEventListener('resize', onResize)

    return () => {
      window.removeEventListener('resize', onResize)
      onDataDisp.dispose()
      ws.close()
      term.dispose()
    }
  }, [containerId])

  if (!containerId) {
    return (
      <div className="rounded-xl border border-[#24324a] bg-[#05080f] p-4 text-xs text-slate-400 font-mono">
        Container must be running to open a shell.
      </div>
    )
  }

  return (
    <div className="h-80 rounded-xl border border-[#24324a] bg-[#05080f] p-2 overflow-hidden">
      <div ref={hostRef} className="h-full w-full" />
    </div>
  )
}
