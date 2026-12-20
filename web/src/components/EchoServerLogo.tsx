interface EchoServerLogoProps {
  size?: number
  className?: string
}

export function EchoServerLogo({ size = 36, className = '' }: EchoServerLogoProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 96 96"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label="EchoServer Logo"
    >
      <rect width="96" height="96" rx="24" fill="#2563EB" />
      <path
        d="M48 48V22M48 48L70.5 61M48 48L25.5 61"
        stroke="#93C5FD"
        strokeWidth="5.2"
        strokeLinecap="round"
      />
      <path
        d="M48 22L70.5 35V61L48 74L25.5 61V35L48 22Z"
        stroke="#FFFFFF"
        strokeWidth="6.5"
        strokeLinejoin="round"
      />
      <circle cx="48" cy="22" r="5.5" fill="#BFDBFE" />
      <circle cx="70.5" cy="61" r="5.5" fill="#BFDBFE" />
      <circle cx="25.5" cy="61" r="5.5" fill="#BFDBFE" />
      <circle cx="48" cy="48" r="10" fill="#FFFFFF" />
    </svg>
  )
}
