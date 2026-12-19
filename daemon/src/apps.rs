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
            });

            entry.total_count += 1;
            if is_running {
                entry.running_count += 1;
            }
            if entry.url_port.is_none() && port.is_some() {
                entry.url_port = port;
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
