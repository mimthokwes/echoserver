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

function matchIconAlias(token: string): string | null {
  for (const [needle, slug] of ICON_ALIASES) {
    if (token === needle || token.includes(needle)) {
      return slug
    }
  }
  return null
}

export function resolveAppIconSlug(
  name: string,
  images: string[] = [],
): string | null {
  // 1. Always prioritize the app/stack name itself (e.g. "immich", "gitea", "nextcloud")
  const byName = matchIconAlias(name.toLowerCase().trim())
  if (byName) return byName

  // 2. Only fall back to image matching for single-image apps/containers.
  // Multi-container Compose stacks (e.g. custom apps with redis/postgres sidecars)
  // should use EchoServer's default icon instead of a dependency's icon.
  if (images.length === 1) {
    return matchIconAlias(normalizeToken(images[0]))
  }

  return null
}
