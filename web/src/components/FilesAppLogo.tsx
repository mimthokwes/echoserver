interface FilesAppLogoProps {
  size?: number
  className?: string
}

export function FilesAppLogo({ size = 56, className = '' }: FilesAppLogoProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 96 96"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label="Files App Logo"
    >
      <defs>
        <linearGradient
          id="filesAppGrad"
          x1="0"
          y1="0"
          x2="96"
          y2="96"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0" stopColor="#3B82F6" />
          <stop offset="1" stopColor="#1D4ED8" />
        </linearGradient>
      </defs>
      <rect width="96" height="96" rx="24" fill="url(#filesAppGrad)" />
      <path d="M21 32C21 28.686 23.686 26 27 26H39C42.314 26 45 28.686 45 32V38H21V32Z" fill="#93C5FD" />
      <rect x="26" y="31" width="44" height="16" rx="4" fill="#DBEAFE" />
      <path
        d="M21 41C21 38.239 23.239 36 26 36H66C70.971 36 75 40.029 75 45V60C75 65.523 70.523 70 65 70H31C25.477 70 21 65.523 21 60V41Z"
        fill="#FFFFFF"
      />
      <rect x="29" y="46" width="22" height="4" rx="2" fill="#93C5FD" />
    </svg>
  )
}
