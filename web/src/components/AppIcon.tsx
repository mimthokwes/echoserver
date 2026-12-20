import { useEffect, useState } from 'react'
import { resolveAppIconSlug } from '../utils/appIcon'

interface AppIconProps {
  name: string
  iconUrl?: string | null
  images?: string[]
  initials: string
  color: string
  size?: 'md' | 'sm'
}

export function AppIcon({
  name,
  iconUrl,
  images = [],
  initials,
  color,
  size = 'md',
}: AppIconProps) {
  const [customFailed, setCustomFailed] = useState(false)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    setCustomFailed(false)
  }, [iconUrl])

  useEffect(() => {
    setFailed(false)
  }, [name, images])

  const slug = resolveAppIconSlug(name, images)

  const imgSize = size === 'sm' ? 'h-9 w-9' : 'h-[60px] w-[60px]'
  const boxSize =
    size === 'sm' ? 'h-9 w-9 rounded-xl' : 'h-[60px] w-[60px] rounded-2xl'
  const fontSize = size === 'sm' ? 'text-sm' : 'text-lg'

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
    <div
      className={`${boxSize} flex items-center justify-center text-white font-bold ${fontSize} shadow-lg shrink-0`}
      style={{ backgroundColor: color }}
    >
      {initials}
    </div>
  )
}
