import { useSyncExternalStore } from 'react'
import { apiFetch } from '../api/client'
import type { SystemStatus } from '../types/system'
import { connectResilientWebSocket } from '../utils/resilientWebSocket'

let currentStatus: SystemStatus | null = null
let subscribers = new Set<() => void>()
let teardownWs: (() => void) | null = null

function notify() {
  for (const listener of subscribers) {
    listener()
  }
}

function startStream() {
  if (teardownWs) return

  const fetchSnapshot = () => {
    apiFetch<SystemStatus>('/api/system/status')
      .then((next) => {
        currentStatus = next
        notify()
      })
      .catch(() => {})
  }

  fetchSnapshot()

  teardownWs = connectResilientWebSocket({
    path: '/ws/system',
    onResume: fetchSnapshot,
    onMessage: (data) => {
      try {
        currentStatus = JSON.parse(data)
        notify()
      } catch {
        // ignore invalid json
      }
    },
  })
}

function subscribe(listener: () => void): () => void {
  subscribers.add(listener)
  startStream()
  return () => {
    subscribers.delete(listener)
    if (subscribers.size === 0 && teardownWs) {
      teardownWs()
      teardownWs = null
    }
  }
}

function getSnapshot(): SystemStatus | null {
  return currentStatus
}

export function useSystemStream(): SystemStatus | null {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
}
