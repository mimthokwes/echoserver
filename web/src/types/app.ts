export interface AppSummary {
  id: string
  name: string
  icon_url?: string | null
  initials: string
  color: string
  running_count: number
  total_count: number
  url_port: number | null
  has_compose: boolean
  images?: string[]
}

export interface AppsListResponse {
  apps: AppSummary[]
  total_apps: number
  running_containers: number
  total_containers: number
  docker_available: boolean
}

export interface PortMapping {
  host: string
  container: string
  protocol: string
}

export interface VolumeMapping {
  host: string
  container: string
}

export interface EnvVar {
  key: string
  value: string
}

export interface ComposeServiceConfig {
  name: string
  image: string
  ports: PortMapping[]
  volumes: VolumeMapping[]
  environment: EnvVar[]
  container_id: string | null
  running: boolean
}

export interface ComposeResponse {
  app_id: string
  compose_path: string
  editable: boolean
  services: ComposeServiceConfig[]
}
