use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize)]
pub struct AppSummary {
    pub id: String,
    pub name: String,
    pub icon_url: Option<String>,
    pub initials: String,
    pub color: String,
    pub running_count: usize,
    pub total_count: usize,
    pub url_port: Option<u16>,
    pub has_compose: bool,
    pub images: Vec<String>,
}

#[derive(Debug, Clone, Serialize)]
pub struct ContainerSummary {
    pub id: String,
    pub name: String,
    pub app_id: String,
    pub image: String,
    pub state: String,
    pub running: bool,
    pub port: Option<u16>,
}

#[derive(Debug, Serialize)]
pub struct AppsListResponse {
    pub apps: Vec<AppSummary>,
    pub containers: Vec<ContainerSummary>,
    pub total_apps: usize,
    pub running_containers: usize,
    pub total_containers: usize,
    pub docker_available: bool,
}

#[derive(Deserialize)]
pub struct AppActionRequest {
    pub action: String,
    #[serde(default)]
    pub remove_data: bool,
    #[serde(default)]
    pub services: Vec<String>,
}

#[derive(Debug, Clone, Serialize)]
pub struct ServiceUpdateStatus {
    pub service: String,
    pub container_name: String,
    pub image: String,
    pub current_digest: Option<String>,
    pub latest_digest: Option<String>,
    pub has_update: bool,
    pub status: String,
    pub error: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct AppUpdateCheckResponse {
    pub app_id: String,
    pub has_compose: bool,
    pub services: Vec<ServiceUpdateStatus>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PortMapping {
    pub host: String,
    pub container: String,
    pub protocol: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct VolumeMapping {
    pub host: String,
    pub container: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct EnvVar {
    pub key: String,
    pub value: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ComposeServiceConfig {
    pub name: String,
    pub image: String,
    #[serde(default)]
    pub image_id: Option<String>,
    pub ports: Vec<PortMapping>,
    pub volumes: Vec<VolumeMapping>,
    pub environment: Vec<EnvVar>,
    pub container_id: Option<String>,
    pub running: bool,
}

#[derive(Serialize)]
pub struct ComposeResponse {
    pub app_id: String,
    pub compose_path: String,
    pub editable: bool,
    pub services: Vec<ComposeServiceConfig>,
}

#[derive(Deserialize)]
pub struct UpdateComposeRequest {
    pub services: Vec<ComposeServiceConfig>,
}

#[derive(Deserialize)]
pub struct UpdateAppMetaRequest {
    pub title: Option<String>,
    pub icon_url: Option<String>,
}

#[derive(Deserialize)]
pub struct CreateAppRequest {
    pub name: String,
    pub mode: String,
    pub yaml: Option<String>,
    pub image: Option<String>,
    #[serde(default)]
    pub ports: Vec<PortMapping>,
    #[serde(default)]
    pub volumes: Vec<VolumeMapping>,
    #[serde(default)]
    pub environment: Vec<EnvVar>,
}
