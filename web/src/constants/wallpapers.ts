export type WallpaperPreset = 'wallpaper0' | 'wallpaper1' | 'custom' | 'none'

export interface WallpaperOption {
  id: 'wallpaper0' | 'wallpaper1'
  label: string
  url: string
}

export const DEFAULT_WALLPAPERS: WallpaperOption[] = [
  {
    id: 'wallpaper0',
    label: 'Wallpaper 1',
    url: '/wallpapers/wallpaper0.webp',
  },
  {
    id: 'wallpaper1',
    label: 'Wallpaper 2',
    url: '/wallpapers/wallpaper1.webp',
  },
]

export const DEFAULT_WALLPAPER_ID: WallpaperPreset = 'wallpaper0'

export function resolveWallpaperUrl(
  preset: WallpaperPreset | undefined,
  hasCustomWallpaper: boolean,
  wallpaperRev: number,
): string | null {
  const active = preset ?? (hasCustomWallpaper ? 'custom' : DEFAULT_WALLPAPER_ID)
  if (active === 'none') return null
  if (active === 'custom') {
    return hasCustomWallpaper ? `/api/wallpaper?v=${wallpaperRev}` : `/wallpapers/${DEFAULT_WALLPAPER_ID}.webp`
  }
  const found = DEFAULT_WALLPAPERS.find((w) => w.id === active)
  return found ? found.url : `/wallpapers/${DEFAULT_WALLPAPER_ID}.webp`
}
