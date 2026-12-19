use std::collections::BTreeMap;

use axum::{
    Json,
    extract::{Path, State},
    http::StatusCode,
    response::{IntoResponse, Response},
};
use bollard::{
    Docker,
    container::{ListContainersOptions, RemoveContainerOptions},
};
use serde::{Deserialize, Serialize};
use tokio::process::Command;

use crate::AppState;

#[derive(Debug, Clone, Serialize)]
pub struct AppSummary {
    pub id: String,
    pub name: String,
    pub initials: String,
    pub color: String,
    pub running_count: usize,
    pub total_count: usize,
    pub url_port: Option<u16>,
    pub has_compose: bool,
    pub images: Vec<String>,
}

#[derive(Debug, Serialize)]
pub struct AppsListResponse {
    pub apps: Vec<AppSummary>,
    pub total_apps: usize,
    pub running_containers: usize,
    pub total_containers: usize,
    pub docker_available: bool,
}

const PALETTE: [&str; 6] = [
    "#2563EB", // blue
    "#D97706", // amber
    "#10B981", // emerald
    "#DB2777", // pink
    "#7C3AED", // violet
    "#0891B2", // cyan
];

fn pick_color(name: &str) -> String {
    let sum: usize = name.bytes().map(|b| b as usize).sum();
    PALETTE[sum % PALETTE.len()].to_string()
}

fn make_initials(name: &str) -> String {
    let cleaned: Vec<char> = name
        .chars()
        .filter(|c| c.is_alphanumeric() || *c == '-' || *c == '_')
        .collect();
    let s: String = cleaned.into_iter().collect();
    let parts: Vec<&str> = s.split(['-', '_']).filter(|p| !p.is_empty()).collect();
    if parts.len() >= 2 {
        let a = parts[0].chars().next().unwrap_or('A');
        let b = parts[1].chars().next().unwrap_or('P');
        return format!("{a}{b}").to_uppercase();
    }
    s.chars()
        .take(2)
        .collect::<String>()
        .to_uppercase()
}

pub async fn list_apps_handler(State(state): State<AppState>) -> impl IntoResponse {
    let stacks_dir = state.config.resolved_stacks_dir();
    let mut grouped: BTreeMap<String, AppSummary> = BTreeMap::new();
    let mut docker_available = false;
    let mut total_containers = 0usize;
    let mut running_containers = 0usize;

    // 1. Scan stacks directory for compose projects
    if let Ok(entries) = std::fs::read_dir(&stacks_dir) {
        for entry in entries.flatten() {
            let path = entry.path();
            if path.is_dir()
                && (path.join("docker-compose.yml").exists()
                    || path.join("docker-compose.yaml").exists()
                    || path.join("compose.yml").exists())
                && let Some(name) = path.file_name().and_then(|n| n.to_str())
            {
                let id = name.to_string();
                let mut images = Vec::new();
                for fname in ["docker-compose.yml", "docker-compose.yaml", "compose.yml"] {
                    let fpath = path.join(fname);
                    if fpath.exists()
                        && let Ok(raw) = std::fs::read_to_string(&fpath)
                        && let Ok(doc) = serde_yaml::from_str::<serde_yaml::Value>(&raw)
                        && let Some(svcs) = doc.get("services").and_then(|v| v.as_mapping())
                    {
                        for (_, svc) in svcs {
                            if let Some(img) = svc.get("image").and_then(|x| x.as_str()) {
                                let s = img.to_string();
                                if !images.contains(&s) {
                                    images.push(s);
                                }
                            }
                        }
                    }
                }
                grouped.insert(
                    id.clone(),
                    AppSummary {
                        id: id.clone(),
                        name: id.clone(),
                        initials: make_initials(&id),
                        color: pick_color(&id),
                        running_count: 0,
                        total_count: 0,
                        url_port: None,
                        has_compose: true,
                        images,
                    },
                );
            }
        }
    }

    // 2. Query Docker daemon via Bollard
    if let Ok(docker) = Docker::connect_with_local_defaults()
        && let Ok(containers) = docker
            .list_containers(Some(ListContainersOptions::<String> {
                all: true,
                ..Default::default()
            }))
            .await
    {
        docker_available = true;
        for c in containers {
            total_containers += 1;
            let is_running = c.state.as_deref() == Some("running");
            if is_running {
                running_containers += 1;
            }

            let labels = c.labels.as_ref();
            let project = labels
                .and_then(|l| l.get("com.docker.compose.project"))
                .cloned()
                .unwrap_or_else(|| {
                    c.names
                        .as_ref()
                        .and_then(|n| n.first())
                        .map(|s| s.trim_start_matches('/').to_string())
                        .unwrap_or_else(|| "container".to_string())
                });

            let port = c
                .ports
                .as_ref()
                .and_then(|ports| ports.iter().find_map(|p| p.public_port));

            let entry = grouped.entry(project.clone()).or_insert_with(|| AppSummary {
                id: project.clone(),
                name: project.clone(),
                initials: make_initials(&project),
                color: pick_color(&project),
                running_count: 0,
                total_count: 0,
                url_port: None,
                has_compose: false,
                images: Vec::new(),
            });

            entry.total_count += 1;
            if is_running {
                entry.running_count += 1;
            }
            if entry.url_port.is_none() && port.is_some() {
                entry.url_port = port;
            }
            if let Some(img) = c.image.as_deref()
                && !img.is_empty()
                && !entry.images.iter().any(|x| x == img)
            {
                entry.images.push(img.to_string());
            }
        }
    }

    let apps: Vec<AppSummary> = grouped.into_values().collect();
    let total_apps = apps.len();

    Json(AppsListResponse {
        apps,
        total_apps,
        running_containers,
        total_containers,
        docker_available,
    })
}

#[derive(Deserialize)]
pub struct AppActionRequest {
    pub action: String,
    #[serde(default)]
    pub remove_data: bool,
}

fn find_compose_dir(stacks_dir: &std::path::Path, app_id: &str) -> Option<std::path::PathBuf> {
    if app_id.contains("..") || app_id.contains('/') || app_id.contains('\\') {
        return None;
    }
    let dir = stacks_dir.join(app_id);
    if dir.is_dir()
        && (dir.join("docker-compose.yml").exists()
            || dir.join("docker-compose.yaml").exists()
            || dir.join("compose.yml").exists())
    {
        Some(dir)
    } else {
        None
    }
}

async fn run_compose(dir: &std::path::Path, args: &[&str]) -> Result<String, String> {
    let out = Command::new("docker")
        .arg("compose")
        .args(args)
        .current_dir(dir)
        .output()
        .await
        .map_err(|e| format!("failed to run docker compose: {e}"))?;

    if out.status.success() {
        Ok(String::from_utf8_lossy(&out.stdout).to_string())
    } else {
        Err(String::from_utf8_lossy(&out.stderr).trim().to_string())
    }
}

pub async fn app_action_handler(
    State(state): State<AppState>,
    Path(app_id): Path<String>,
    Json(body): Json<AppActionRequest>,
) -> Response {
    let stacks_dir = state.config.resolved_stacks_dir();
    let compose_dir = find_compose_dir(&stacks_dir, &app_id);

    if let Some(dir) = compose_dir {
        let res = match body.action.as_str() {
            "start" => run_compose(&dir, &["up", "-d"]).await,
            "stop" => run_compose(&dir, &["stop"]).await,
            "restart" => run_compose(&dir, &["restart"]).await,
            "update" => match run_compose(&dir, &["pull"]).await {
                Ok(_) => run_compose(&dir, &["up", "-d"]).await,
                Err(e) => Err(e),
            },
            "uninstall" => {
                let down = run_compose(&dir, &["down"]).await;
                if down.is_ok() && body.remove_data {
                    let _ = std::fs::remove_dir_all(&dir);
                }
                down
            }
            _ => return (StatusCode::BAD_REQUEST, Json(serde_json::json!({ "error": "Unsupported action" }))).into_response(),
        };

        return match res {
            Ok(output) => (StatusCode::OK, Json(serde_json::json!({ "ok": true, "output": output }))).into_response(),
            Err(e) => (StatusCode::INTERNAL_SERVER_ERROR, Json(serde_json::json!({ "error": e }))).into_response(),
        };
    }

    // Fallback: standalone container(s) via Bollard
    let Ok(docker) = Docker::connect_with_local_defaults() else {
        return (
            StatusCode::SERVICE_UNAVAILABLE,
            Json(serde_json::json!({ "error": "Docker daemon unavailable" })),
        )
            .into_response();
    };

    let containers = docker
        .list_containers(Some(ListContainersOptions::<String> {
            all: true,
            ..Default::default()
        }))
        .await
        .unwrap_or_default();

    let matching: Vec<String> = containers
        .into_iter()
        .filter(|c| {
            let proj = c
                .labels
                .as_ref()
                .and_then(|l| l.get("com.docker.compose.project"))
                .map(String::as_str);
            let name = c
                .names
                .as_ref()
                .and_then(|n| n.first())
                .map(|s| s.trim_start_matches('/'));
            proj == Some(app_id.as_str()) || name == Some(app_id.as_str())
        })
        .filter_map(|c| c.id)
        .collect();

    if matching.is_empty() {
        return (
            StatusCode::NOT_FOUND,
            Json(serde_json::json!({ "error": "App or container not found" })),
        )
            .into_response();
    }

    for cid in matching {
        let res = match body.action.as_str() {
            "start" => docker.start_container::<String>(&cid, None).await,
            "stop" => docker.stop_container(&cid, None).await,
            "restart" => docker.restart_container(&cid, None).await,
            "uninstall" => {
                docker
                    .remove_container(
                        &cid,
                        Some(RemoveContainerOptions {
                            force: true,
                            ..Default::default()
                        }),
                    )
                    .await
            }
            "update" => {
                return (
                    StatusCode::BAD_REQUEST,
                    Json(serde_json::json!({ "error": "Update requires a compose stack" })),
                )
                    .into_response();
            }
            _ => {
                return (
                    StatusCode::BAD_REQUEST,
                    Json(serde_json::json!({ "error": "Unsupported action" })),
                )
                    .into_response();
            }
        };
        if let Err(e) = res {
            return (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(serde_json::json!({ "error": e.to_string() })),
            )
                .into_response();
        }
    }

    (StatusCode::OK, Json(serde_json::json!({ "ok": true }))).into_response()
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

fn find_compose_file(stacks_dir: &std::path::Path, app_id: &str) -> Option<std::path::PathBuf> {
    let dir = find_compose_dir(stacks_dir, app_id)?;
    for name in ["docker-compose.yml", "docker-compose.yaml", "compose.yml"] {
        let p = dir.join(name);
        if p.exists() {
            return Some(p);
        }
    }
    None
}

fn parse_port_str(s: &str) -> PortMapping {
    let (base, proto) = if let Some((b, p)) = s.rsplit_once('/') {
        (b, p.to_uppercase())
    } else {
        (s, "TCP".to_string())
    };
    let parts: Vec<&str> = base.split(':').collect();
    match parts.len() {
        1 => PortMapping {
            host: parts[0].to_string(),
            container: parts[0].to_string(),
            protocol: proto,
        },
        2 => PortMapping {
            host: parts[0].to_string(),
            container: parts[1].to_string(),
            protocol: proto,
        },
        _ => PortMapping {
            host: parts[parts.len() - 2].to_string(),
            container: parts[parts.len() - 1].to_string(),
            protocol: proto,
        },
    }
}

fn parse_volume_str(s: &str) -> VolumeMapping {
    let mut parts = s.splitn(3, ':');
    let host = parts.next().unwrap_or_default().to_string();
    let container = parts.next().unwrap_or_default().to_string();
    VolumeMapping { host, container }
}

pub async fn get_compose_handler(
    State(state): State<AppState>,
    Path(app_id): Path<String>,
) -> Response {
    let stacks_dir = state.config.resolved_stacks_dir();
    let compose_file = find_compose_file(&stacks_dir, &app_id);

    // Fetch live containers for status & IDs
    let mut container_map: BTreeMap<String, (String, bool, String)> = BTreeMap::new();
    if let Ok(docker) = Docker::connect_with_local_defaults()
        && let Ok(list) = docker
            .list_containers(Some(ListContainersOptions::<String> {
                all: true,
                ..Default::default()
            }))
            .await
    {
        for c in list {
            let proj = c
                .labels
                .as_ref()
                .and_then(|l| l.get("com.docker.compose.project"))
                .map(String::as_str);
            let cname = c
                .names
                .as_ref()
                .and_then(|n| n.first())
                .map(|s| s.trim_start_matches('/').to_string())
                .unwrap_or_default();

            if proj == Some(app_id.as_str()) || cname == app_id {
                let svc_name = c
                    .labels
                    .as_ref()
                    .and_then(|l| l.get("com.docker.compose.service"))
                    .cloned()
                    .unwrap_or_else(|| cname.clone());
                let short_id = c
                    .id
                    .as_deref()
                    .unwrap_or_default()
                    .chars()
                    .take(12)
                    .collect::<String>();
                let running = c.state.as_deref() == Some("running");
                let image = c.image.unwrap_or_default();
                container_map.insert(svc_name, (short_id, running, image));
            }
        }
    }

    if let Some(path) = compose_file {
        let Ok(raw) = std::fs::read_to_string(&path) else {
            return (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(serde_json::json!({ "error": "Failed to read compose file" })),
            )
                .into_response();
        };
        let Ok(doc) = serde_yaml::from_str::<serde_yaml::Value>(&raw) else {
            return (
                StatusCode::BAD_REQUEST,
                Json(serde_json::json!({ "error": "Invalid YAML in compose file" })),
            )
                .into_response();
        };

        let mut services = Vec::new();
        if let Some(svc_map) = doc.get("services").and_then(|v| v.as_mapping()) {
            for (k, v) in svc_map {
                let Some(name) = k.as_str().map(str::to_string) else {
                    continue;
                };
                let image = v
                    .get("image")
                    .and_then(|x| x.as_str())
                    .unwrap_or_default()
                    .to_string();

                let ports = v
                    .get("ports")
                    .and_then(|x| x.as_sequence())
                    .map(|seq| {
                        seq.iter()
                            .filter_map(|item| item.as_str().map(parse_port_str))
                            .collect()
                    })
                    .unwrap_or_default();

                let volumes = v
                    .get("volumes")
                    .and_then(|x| x.as_sequence())
                    .map(|seq| {
                        seq.iter()
                            .filter_map(|item| item.as_str().map(parse_volume_str))
                            .collect()
                    })
                    .unwrap_or_default();

                let environment = match v.get("environment") {
                    Some(serde_yaml::Value::Sequence(seq)) => seq
                        .iter()
                        .filter_map(|item| item.as_str())
                        .map(|s| {
                            let (key, val) = s.split_once('=').unwrap_or((s, ""));
                            EnvVar {
                                key: key.to_string(),
                                value: val.to_string(),
                            }
                        })
                        .collect(),
                    Some(serde_yaml::Value::Mapping(map)) => map
                        .iter()
                        .filter_map(|(ek, ev)| {
                            let key = ek.as_str()?.to_string();
                            let value = match ev {
                                serde_yaml::Value::String(s) => s.clone(),
                                serde_yaml::Value::Number(n) => n.to_string(),
                                serde_yaml::Value::Bool(b) => b.to_string(),
                                _ => String::new(),
                            };
                            Some(EnvVar { key, value })
                        })
                        .collect(),
                    _ => Vec::new(),
                };

                let (container_id, running) = container_map
                    .get(&name)
                    .map(|(id, run, _)| (Some(id.clone()), *run))
                    .unwrap_or((None, false));

                services.push(ComposeServiceConfig {
                    name,
                    image,
                    ports,
                    volumes,
                    environment,
                    container_id,
                    running,
                });
            }
        }

        let rel_path = format!(
            "{}/{}",
            app_id,
            path.file_name().and_then(|n| n.to_str()).unwrap_or("docker-compose.yml")
        );

        return Json(ComposeResponse {
            app_id,
            compose_path: rel_path,
            editable: true,
            services,
        })
        .into_response();
    }

    // Read-only fallback for standalone containers without compose file
    if container_map.is_empty() {
        return (
            StatusCode::NOT_FOUND,
            Json(serde_json::json!({ "error": "App not found" })),
        )
            .into_response();
    }

    let services = container_map
        .into_iter()
        .map(|(name, (cid, running, image))| ComposeServiceConfig {
            name,
            image,
            ports: Vec::new(),
            volumes: Vec::new(),
            environment: Vec::new(),
            container_id: Some(cid),
            running,
        })
        .collect();

    Json(ComposeResponse {
        app_id,
        compose_path: "standalone container (read-only)".to_string(),
        editable: false,
        services,
    })
    .into_response()
}

pub async fn update_compose_handler(
    State(state): State<AppState>,
    Path(app_id): Path<String>,
    Json(body): Json<UpdateComposeRequest>,
) -> Response {
    let stacks_dir = state.config.resolved_stacks_dir();
    let Some(path) = find_compose_file(&stacks_dir, &app_id) else {
        return (
            StatusCode::NOT_FOUND,
            Json(serde_json::json!({ "error": "Compose file not found for app" })),
        )
            .into_response();
    };

    let Ok(raw) = std::fs::read_to_string(&path) else {
        return (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(serde_json::json!({ "error": "Failed to read compose file" })),
        )
            .into_response();
    };

    let Ok(mut doc) = serde_yaml::from_str::<serde_yaml::Value>(&raw) else {
        return (
            StatusCode::BAD_REQUEST,
            Json(serde_json::json!({ "error": "Invalid YAML in compose file" })),
        )
            .into_response();
    };

    if let Some(svc_map) = doc.get_mut("services").and_then(|v| v.as_mapping_mut()) {
        for svc in body.services {
            let key = serde_yaml::Value::String(svc.name.clone());
            if let Some(target) = svc_map.get_mut(&key).and_then(|v| v.as_mapping_mut()) {
                target.insert(
                    serde_yaml::Value::String("image".to_string()),
                    serde_yaml::Value::String(svc.image),
                );

                if svc.ports.is_empty() {
                    target.remove(&serde_yaml::Value::String("ports".to_string()));
                } else {
                    let seq = svc
                        .ports
                        .into_iter()
                        .filter(|p| !p.host.trim().is_empty() && !p.container.trim().is_empty())
                        .map(|p| {
                            let proto = p.protocol.trim().to_lowercase();
                            let entry = if proto == "udp" {
                                format!("{}:{}/udp", p.host.trim(), p.container.trim())
                            } else {
                                format!("{}:{}", p.host.trim(), p.container.trim())
                            };
                            serde_yaml::Value::String(entry)
                        })
                        .collect();
                    target.insert(
                        serde_yaml::Value::String("ports".to_string()),
                        serde_yaml::Value::Sequence(seq),
                    );
                }

                if svc.volumes.is_empty() {
                    target.remove(&serde_yaml::Value::String("volumes".to_string()));
                } else {
                    let seq = svc
                        .volumes
                        .into_iter()
                        .filter(|v| !v.host.trim().is_empty() && !v.container.trim().is_empty())
                        .map(|v| {
                            serde_yaml::Value::String(format!(
                                "{}:{}",
                                v.host.trim(),
                                v.container.trim()
                            ))
                        })
                        .collect();
                    target.insert(
                        serde_yaml::Value::String("volumes".to_string()),
                        serde_yaml::Value::Sequence(seq),
                    );
                }

                if svc.environment.is_empty() {
                    target.remove(&serde_yaml::Value::String("environment".to_string()));
                } else {
                    let mut env_map = serde_yaml::Mapping::new();
                    for env in svc.environment {
                        if !env.key.trim().is_empty() {
                            env_map.insert(
                                serde_yaml::Value::String(env.key.trim().to_string()),
                                serde_yaml::Value::String(env.value),
                            );
                        }
                    }
                    target.insert(
                        serde_yaml::Value::String("environment".to_string()),
                        serde_yaml::Value::Mapping(env_map),
                    );
                }
            }
        }
    }

    let Ok(updated_yaml) = serde_yaml::to_string(&doc) else {
        return (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(serde_json::json!({ "error": "Failed to serialize YAML" })),
        )
            .into_response();
    };

    if let Err(e) = std::fs::write(&path, updated_yaml) {
        return (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(serde_json::json!({ "error": format!("Failed to write compose file: {e}") })),
        )
            .into_response();
    }

    let dir = path.parent().unwrap_or(&stacks_dir);
    match run_compose(dir, &["up", "-d"]).await {
        Ok(out) => (StatusCode::OK, Json(serde_json::json!({ "ok": true, "output": out }))).into_response(),
        Err(e) => (StatusCode::INTERNAL_SERVER_ERROR, Json(serde_json::json!({ "error": e }))).into_response(),
    }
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

pub async fn create_app_handler(
    State(state): State<AppState>,
    Json(body): Json<CreateAppRequest>,
) -> Response {
    let app_name = body.name.trim();
    if app_name.is_empty()
        || !app_name
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_')
    {
        return (
            StatusCode::BAD_REQUEST,
            Json(serde_json::json!({
                "error": "App name must contain only letters, numbers, '-' or '_'"
            })),
        )
            .into_response();
    }

    let stacks_dir = state.config.resolved_stacks_dir();
    let app_dir = stacks_dir.join(app_name);
    if app_dir.exists() {
        return (
            StatusCode::CONFLICT,
            Json(serde_json::json!({ "error": "An app with this name already exists" })),
        )
            .into_response();
    }

    let compose_yaml = if body.mode == "yaml" {
        let raw = body.yaml.unwrap_or_default();
        if raw.trim().is_empty() || serde_yaml::from_str::<serde_yaml::Value>(&raw).is_err() {
            return (
                StatusCode::BAD_REQUEST,
                Json(serde_json::json!({ "error": "Invalid Docker Compose YAML" })),
            )
                .into_response();
        }
        raw
    } else {
        let image = body.image.unwrap_or_default().trim().to_string();
        if image.is_empty() {
            return (
                StatusCode::BAD_REQUEST,
                Json(serde_json::json!({ "error": "Docker image is required" })),
            )
                .into_response();
        }

        let mut svc = serde_yaml::Mapping::new();
        svc.insert(
            serde_yaml::Value::String("image".into()),
            serde_yaml::Value::String(image),
        );
        svc.insert(
            serde_yaml::Value::String("restart".into()),
            serde_yaml::Value::String("unless-stopped".into()),
        );

        let ports: Vec<serde_yaml::Value> = body
            .ports
            .into_iter()
            .filter(|p| !p.host.trim().is_empty() && !p.container.trim().is_empty())
            .map(|p| {
                let proto = p.protocol.trim().to_lowercase();
                let entry = if proto == "udp" {
                    format!("{}:{}/udp", p.host.trim(), p.container.trim())
                } else {
                    format!("{}:{}", p.host.trim(), p.container.trim())
                };
                serde_yaml::Value::String(entry)
            })
            .collect();
        if !ports.is_empty() {
            svc.insert(
                serde_yaml::Value::String("ports".into()),
                serde_yaml::Value::Sequence(ports),
            );
        }

        let vols: Vec<serde_yaml::Value> = body
            .volumes
            .into_iter()
            .filter(|v| !v.host.trim().is_empty() && !v.container.trim().is_empty())
            .map(|v| {
                serde_yaml::Value::String(format!("{}:{}", v.host.trim(), v.container.trim()))
            })
            .collect();
        if !vols.is_empty() {
            svc.insert(
                serde_yaml::Value::String("volumes".into()),
                serde_yaml::Value::Sequence(vols),
            );
        }

        let mut env_map = serde_yaml::Mapping::new();
        for env in body.environment {
            if !env.key.trim().is_empty() {
                env_map.insert(
                    serde_yaml::Value::String(env.key.trim().to_string()),
                    serde_yaml::Value::String(env.value),
                );
            }
        }
        if !env_map.is_empty() {
            svc.insert(
                serde_yaml::Value::String("environment".into()),
                serde_yaml::Value::Mapping(env_map),
            );
        }

        let mut services = serde_yaml::Mapping::new();
        services.insert(
            serde_yaml::Value::String(app_name.to_string()),
            serde_yaml::Value::Mapping(svc),
        );

        let mut root = serde_yaml::Mapping::new();
        root.insert(
            serde_yaml::Value::String("services".into()),
            serde_yaml::Value::Mapping(services),
        );

        serde_yaml::to_string(&serde_yaml::Value::Mapping(root)).unwrap_or_default()
    };

    if let Err(e) = std::fs::create_dir_all(&app_dir) {
        return (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(serde_json::json!({ "error": format!("Failed to create stack dir: {e}") })),
        )
            .into_response();
    }

    let compose_path = app_dir.join("docker-compose.yml");
    if let Err(e) = std::fs::write(&compose_path, &compose_yaml) {
        let _ = std::fs::remove_dir_all(&app_dir);
        return (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(serde_json::json!({ "error": format!("Failed to write compose file: {e}") })),
        )
            .into_response();
    }

    match run_compose(&app_dir, &["up", "-d"]).await {
        Ok(output) => (
            StatusCode::CREATED,
            Json(serde_json::json!({ "ok": true, "id": app_name, "output": output })),
        )
            .into_response(),
        Err(e) => (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(serde_json::json!({ "error": e })),
        )
            .into_response(),
    }
}
