import { useEffect, useId, useState } from 'react'
import { resolveAppIconSlug } from '../utils/appIcon'

interface AppIconProps {
  name: string
  iconUrl?: string | null
  images?: string[]
  initials?: string
  color?: string
  size?: 'md' | 'sm'
}

export function AppIcon({
  name,
  iconUrl,
  images = [],
  size = 'md',
}: AppIconProps) {
  const [customFailed, setCustomFailed] = useState(false)
  const [failed, setFailed] = useState(false)
  const gradId = useId()

  useEffect(() => {
    setCustomFailed(false)
  }, [iconUrl])

  useEffect(() => {
    setFailed(false)
  }, [name, images])

  const slug = resolveAppIconSlug(name, images)
  const imgSize = size === 'sm' ? 'h-9 w-9' : 'h-[60px] w-[60px]'

  const cleanIconUrl = iconUrl?.trim()
  if (cleanIconUrl && !customFailed) {
    return (
      <img
        src={cleanIconUrl}
        alt={name}
        onError={() => setCustomFailed(true)}
        className={`${imgSize} object-contain rounded-xl drop-shadow-lg shrink-0`}
      />
    )
  }

  if (slug && !failed) {
    return (
      <img
        src={`/icons/apps/${slug}.svg`}
        alt={name}
        onError={() => setFailed(true)}
        className={`${imgSize} object-contain drop-shadow-lg shrink-0`}
      />
    )
  }

  return (
    <svg
      viewBox="0 0 96 96"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-label={name}
      className={`${imgSize} drop-shadow-lg shrink-0`}
    >
      <defs>
        <linearGradient
          id={gradId}
          x1="12"
          y1="6"
          x2="84"
          y2="90"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0" stopColor="#2563EB" />
          <stop offset="1" stopColor="#1E3A8A" />
        </linearGradient>
      </defs>
      <path
        d="M48 6L84.4 27V69L48 90L11.6 69V27L48 6Z"
        fill={`url(#${gradId})`}
        stroke="#93C5FD"
        strokeWidth="3"
        strokeLinejoin="round"
      />
      <circle cx="48" cy="48" r="14" fill="#FFFFFF" />
    </svg>
  )
}
