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

export interface ContainerSummary {
  id: string
  name: string
  app_id: string
  image: string
  state: string
  running: boolean
  port: number | null
}

export interface AppsListResponse {
  apps: AppSummary[]
  containers?: ContainerSummary[]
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
  image_id?: string | null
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

export type ServiceUpdateState =
  | 'update_available'
  | 'up_to_date'
  | 'local_only'
  | 'error'

export interface ServiceUpdateStatus {
  service: string
  container_name: string
  image: string
  current_digest: string | null
  latest_digest: string | null
  has_update: boolean
  status: ServiceUpdateState
  error: string | null
}

export interface AppUpdateCheckResponse {
  app_id: string
  has_compose: boolean
  services: ServiceUpdateStatus[]
}
