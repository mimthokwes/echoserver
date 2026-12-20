import { useId } from 'react'

interface CircularGaugeProps {
  percent: number
  color?: string
  label: string
  sublabel: string
}

export function CircularGauge({
  percent,
  color = '#3b82f6',
  label,
  sublabel,
}: CircularGaugeProps) {
  const gradId = useId()
  const clamped = Math.max(0, Math.min(100, percent))
  const radius = 34
  const circumference = 2 * Math.PI * radius
  const arcLength = circumference * 0.75
  const progressLength = (clamped / 100) * arcLength

  return (
    <div className="flex flex-col items-center">
      <div className="relative h-[88px] w-[88px] flex items-center justify-center">
        <svg
          className="h-[88px] w-[88px] rotate-[135deg]"
          viewBox="0 0 88 88"
        >
          <defs>
            <linearGradient
              id={gradId}
              gradientUnits="userSpaceOnUse"
              x1="44"
              y1="44"
              x2="44"
              y2="10"
            >
              <stop offset="0%" stopColor={color} />
              <stop offset="16%" stopColor={color} />
              <stop offset="55%" stopColor="#f59e0b" />
              <stop offset="88%" stopColor="#ef4444" />
              <stop offset="100%" stopColor="#ef4444" />
            </linearGradient>
          </defs>
          <circle
            cx="44"
            cy="44"
            r={radius}
            fill="none"
            stroke="rgba(255, 255, 255, 0.22)"
            strokeWidth="8.5"
            strokeLinecap="round"
            strokeDasharray={`${arcLength} ${circumference}`}
          />
          {clamped > 0 && (
            <circle
              cx="44"
              cy="44"
              r={radius}
              fill="none"
              stroke={`url(#${gradId})`}
              strokeWidth="8.5"
              strokeLinecap="round"
              strokeDasharray={`${progressLength} ${circumference}`}
              className="transition-all duration-500"
            />
          )}
        </svg>
        <div className="absolute inset-0 flex items-center justify-center pb-1 pl-1.5">
          <span className="text-xl font-medium text-white tracking-tight">
            {Math.round(clamped)}
          </span>
          <span className="text-[11px] text-white/85 ml-0.5 mt-1">%</span>
        </div>
        <span className="absolute bottom-0.5 text-[11px] font-medium text-white">
          {label}
        </span>
      </div>
      <span className="text-[11px] text-white/90 font-mono mt-1">
        {sublabel}
      </span>
    </div>
  )
}
