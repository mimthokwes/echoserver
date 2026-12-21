export interface ResilientWebSocketOptions {
  path: string
  onMessage: (data: string) => void
  onResume?: () => void
  initialDelayMs?: number
  staleTimeoutMs?: number
}

/**
 * Opens a WebSocket that automatically reconnects with exponential backoff,
 * pauses reconnects while the tab is hidden, and recovers immediately when
 * the tab becomes visible or network connectivity returns.
 */
export function connectResilientWebSocket({
  path,
  onMessage,
  onResume,
  initialDelayMs = 60,
  staleTimeoutMs = 15_000,
}: ResilientWebSocketOptions): () => void {
  let disposed = false
  let ws: WebSocket | null = null
  let reconnectTimer: number | null = null
  let attempt = 0
  let lastMessageAt = Date.now()

  const clearReconnectTimer = () => {
    if (reconnectTimer !== null) {
      window.clearTimeout(reconnectTimer)
      reconnectTimer = null
    }
  }

  const connect = () => {
    if (disposed) return
    if (document.visibilityState === 'hidden') return
    if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) {
      return
    }

    clearReconnectTimer()
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
    const socket = new WebSocket(`${proto}//${window.location.host}${path}`)
    ws = socket
    lastMessageAt = Date.now()

    socket.onopen = () => {
      if (disposed || ws !== socket) return
      attempt = 0
      lastMessageAt = Date.now()
    }

    socket.onmessage = (evt) => {
      if (disposed || ws !== socket) return
      lastMessageAt = Date.now()
      onMessage(evt.data)
    }

    socket.onerror = () => {
      if (socket.readyState === WebSocket.OPEN || socket.readyState === WebSocket.CONNECTING) {
        socket.close()
      }
    }

    socket.onclose = () => {
      if (ws === socket) {
        ws = null
      }
      if (disposed || document.visibilityState === 'hidden') return
      const delay = Math.min(1000 * 2 ** attempt, 15_000)
      attempt += 1
      clearReconnectTimer()
      reconnectTimer = window.setTimeout(connect, delay)
    }
  }

  const handleResume = () => {
    if (disposed || document.visibilityState !== 'visible') return
    onResume?.()
    if (!ws || ws.readyState === WebSocket.CLOSED || ws.readyState === WebSocket.CLOSING) {
      attempt = 0
      connect()
    }
  }

  const watchdogId = window.setInterval(() => {
    if (disposed || document.visibilityState !== 'visible') return
    if (ws && ws.readyState === WebSocket.OPEN && Date.now() - lastMessageAt > staleTimeoutMs) {
      ws.close()
    }
  }, 5_000)

  const initialTimer = window.setTimeout(connect, initialDelayMs)
  document.addEventListener('visibilitychange', handleResume)
  window.addEventListener('online', handleResume)

  return () => {
    disposed = true
    window.clearTimeout(initialTimer)
    window.clearInterval(watchdogId)
    clearReconnectTimer()
    document.removeEventListener('visibilitychange', handleResume)
    window.removeEventListener('online', handleResume)
    if (ws) {
      ws.onclose = null
      ws.close()
      ws = null
    }
  }
}
