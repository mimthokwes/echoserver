import { ArrowDown, ArrowUp } from 'lucide-react'
import type { SystemStatus } from '../../../types/system'
import { formatBytesPerSec, formatGB } from '../../../utils/format'
import { CircularGauge } from '../../CircularGauge'

interface SystemStatusCardProps {
  sys: SystemStatus | null
}

export function SystemStatusCard({ sys }: SystemStatusCardProps) {
  return (
    <div
      data-surface="interactive"
      className="rounded-2xl border border-white/15 bg-[#182234]/40 backdrop-blur-[4px] px-4 py-3.5"
    >
      <div className="text-xs font-semibold text-slate-100 mb-2.5">
        System Status
      </div>
      <div className="flex items-center justify-around py-0.5">
        <CircularGauge
          percent={sys?.cpu_percent ?? 0}
          color="#3b82f6"
          label="CPU"
          sublabel={
            sys?.temp_celsius != null
              ? `${Math.round(sys.temp_celsius)}°C`
              : '--°C'
          }
        />
        <CircularGauge
          percent={sys?.ram_percent ?? 0}
          color="#3b82f6"
          label="RAM"
          sublabel={sys ? `${formatGB(sys.ram_total_bytes)} GB` : '-- GB'}
        />
      </div>

      <div className="mt-3 pt-2.5 border-t border-[#334155]/60 flex items-center justify-between text-[11px]">
        <span className="text-slate-300/80">Network</span>
        <div className="flex items-center gap-2.5 font-mono text-slate-100">
          <span className="inline-flex items-center gap-0.5">
            <ArrowDown className="h-3 w-3 text-slate-400" />
            {sys ? formatBytesPerSec(sys.net_rx_bytes_sec) : '0 B/s'}
          </span>
          <span className="inline-flex items-center gap-0.5">
            <ArrowUp className="h-3 w-3 text-slate-400" />
            {sys ? formatBytesPerSec(sys.net_tx_bytes_sec) : '0 B/s'}
          </span>
        </div>
      </div>
    </div>
  )
}
