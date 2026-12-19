import { useState } from 'react'

const ICON_ALIASES: Array<[string, string]> = [
  ['mariadb', 'mariadb'],
  ['mysql', 'mysql'],
  ['postgres', 'postgresql'],
  ['postgresql', 'postgresql'],
  ['redis', 'redis'],
  ['mongo', 'mongodb'],
  ['mongodb', 'mongodb'],
  ['nginx', 'nginx'],
  ['caddy', 'caddy'],
  ['traefik', 'traefik'],
  ['portainer', 'portainer'],
  ['jellyfin', 'jellyfin'],
  ['plex', 'plex'],
  ['immich', 'immich'],
  ['nextcloud', 'nextcloud'],
  ['vaultwarden', 'vaultwarden'],
  ['bitwarden', 'vaultwarden'],
  ['pihole', 'pi-hole'],
  ['pi-hole', 'pi-hole'],
  ['adguard', 'adguard-home'],
  ['homeassistant', 'home-assistant'],
  ['home-assistant', 'home-assistant'],
  ['grafana', 'grafana'],
  ['prometheus', 'prometheus'],
  ['gitea', 'gitea'],
  ['minio', 'minio'],
  ['n8n', 'n8n'],
  ['ollama', 'ollama'],
  ['open-webui', 'open-webui'],
  ['openwebui', 'open-webui'],
  ['uptime-kuma', 'uptime-kuma'],
  ['qbittorrent', 'qbittorrent'],
  ['cloudflared', 'cloudflare'],
  ['cloudflare', 'cloudflare'],
  ['phpmyadmin', 'phpmyadmin'],
  ['adminer', 'adminer'],
  ['nodejs', 'nodejs'],
  ['node', 'nodejs'],
  ['python', 'python'],
  ['golang', 'go'],
  ['rust', 'rust'],
  ['docker', 'docker'],
]

function normalizeToken(raw: string): string {
  const withoutTag = raw.split(':')[0] ?? raw
  const lastSeg = withoutTag.split('/').pop() ?? withoutTag
  return lastSeg.toLowerCase().trim()
}

export function resolveAppIconSlug(
  name: string,
  images: string[] = [],
): string | null {
  const candidates = [...images.map(normalizeToken), name.toLowerCase().trim()]
  for (const cand of candidates) {
    for (const [needle, slug] of ICON_ALIASES) {
      if (cand === needle || cand.includes(needle)) {
        return slug
      }
    }
  }
  return null
}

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

  const boxSize = size === 'sm' ? 'h-9 w-9 rounded-xl' : 'h-14 w-14 rounded-2xl'
  const pad = size === 'sm' ? 'p-1.5' : 'p-2.5'
  const fontSize = size === 'sm' ? 'text-sm' : 'text-lg'

  if (slug && !failed) {
    return (
      <div
        className={`${boxSize} ${pad} bg-white/10 border border-white/15 flex items-center justify-center shadow-lg shrink-0`}
      >
        <img
          src={`/icons/apps/${slug}.svg`}
          alt={name}
          onError={() => setFailed(true)}
          className="h-full w-full object-contain"
        />
      </div>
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
