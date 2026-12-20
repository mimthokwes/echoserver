export interface StorageSummary {
  label: string
  used_bytes: number
  total_bytes: number
  percent: number
  healthy: boolean
}

export interface SystemStatus {
  cpu_percent: number
  temp_celsius: number | null
  ram_used_bytes: number
  ram_total_bytes: number
  ram_percent: number
  net_rx_bytes_sec: number
  net_tx_bytes_sec: number
  uptime_seconds: number
  load_avg_1m: number
  storage: StorageSummary
}
