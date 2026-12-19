interface DockraLogoProps {
  size?: number
  className?: string
}

export function DockraLogo({ size = 36, className = '' }: DockraLogoProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 96 96"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label="Dockra Logo"
    >
      <rect width="96" height="96" rx="24" fill="#2563EB" />
      <path d="M24 24H51V42H36V57H24V24Z" fill="#FFFFFF" />
      <rect x="42" y="48" width="30" height="24" rx="6" fill="#BFDBFE" />
      <rect x="57" y="24" width="15" height="18" rx="4.5" fill="#93C5FD" />
    </svg>
  )
}
