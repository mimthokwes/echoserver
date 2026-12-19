interface CircularGaugeProps {
  percent: number
  color: string
  label: string
  sublabel: string
}

export function CircularGauge({
  percent,
  color,
  label,
  sublabel,
}: CircularGaugeProps) {
  const clamped = Math.max(0, Math.min(100, percent))
  const radius = 30
  const circumference = 2 * Math.PI * radius
  const dashOffset = circumference - (clamped / 100) * circumference

  return (
    <div className="flex flex-col items-center">
      <div className="relative h-20 w-20 flex items-center justify-center">
        <svg className="h-20 w-20 -rotate-90" viewBox="0 0 76 76">
          <circle
            cx="38"
            cy="38"
            r={radius}
            fill="none"
            stroke="#1e293b"
            strokeWidth="6"
          />
          <circle
            cx="38"
            cy="38"
            r={radius}
            fill="none"
            stroke={color}
            strokeWidth="6"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            className="transition-all duration-500"
          />
        </svg>
        <div className="absolute inset-0 flex items-center justify-center">
          <span className="text-lg font-semibold text-slate-50">
            {Math.round(clamped)}
          </span>
          <span className="text-[10px] text-slate-400 ml-0.5 mt-1">%</span>
        </div>
      </div>
      <span className="text-[11px] font-medium text-slate-400 mt-1">{label}</span>
      <span className="text-[11px] text-slate-500 font-mono">{sublabel}</span>
    </div>
  )
}
