import { useState } from 'react'
import { resolveAppIconSlug } from '../utils/appIcon'

interface AppIconProps {
  name: string
  images?: string[]
  initials: string
  color: string
  size?: 'md' | 'sm'
}

export function AppIcon({
  name,
  images = [],
  initials,
  color,
  size = 'md',
}: AppIconProps) {
  const [failed, setFailed] = useState(false)
  const slug = resolveAppIconSlug(name, images)

  const imgSize = size === 'sm' ? 'h-9 w-9' : 'h-[60px] w-[60px]'
  const boxSize =
    size === 'sm' ? 'h-9 w-9 rounded-xl' : 'h-[60px] w-[60px] rounded-2xl'
  const fontSize = size === 'sm' ? 'text-sm' : 'text-lg'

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
