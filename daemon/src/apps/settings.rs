use std::collections::BTreeMap;

use axum::{
    Json,
    extract::{Path, State},
    http::StatusCode,
    response::{IntoResponse, Response},
};
use bollard::container::ListContainersOptions;

use crate::AppState;

use super::{
    compose::{
        apply_service_config, find_compose_file, parse_port_str, parse_volume_str, run_compose,
    },
    models::{
        ComposeResponse, ComposeServiceConfig, EnvVar, UpdateAppMetaRequest, UpdateComposeRequest,
    },
};

pub async fn update_app_meta_handler(
    State(state): State<AppState>,
    Path(app_id): Path<String>,
    Json(body): Json<UpdateAppMetaRequest>,
) -> Response {
    if app_id.trim().is_empty() || app_id.contains("..") || app_id.contains('/') {
        return (
            StatusCode::BAD_REQUEST,
            Json(serde_json::json!({ "error": "Invalid app id" })),
        )
            .into_response();
    }

    match state.db.set_app_meta(
        &app_id,
        body.title.as_deref(),
        body.icon_url.as_deref(),
    ) {
        Ok(()) => Json(serde_json::json!({ "ok": true })).into_response(),
        Err(e) => (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(serde_json::json!({ "error": e })),
        )
            .into_response(),
    }
}

pub async fn get_compose_handler(
    State(state): State<AppState>,
    Path(app_id): Path<String>,
) -> Response {
    let stacks_dir = state.config.resolved_stacks_dir();
    let compose_file = find_compose_file(&stacks_dir, &app_id);

    // Fetch live containers for status & IDs
    struct LiveContainerInfo {
        full_id: String,
        short_id: String,
        running: bool,
        image: String,
        image_id: Option<String>,
        config_file: Option<String>,
    }

    let docker = state.docker.as_ref();
    let mut container_map: BTreeMap<String, LiveContainerInfo> = BTreeMap::new();
    if let Some(docker) = docker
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
                let config_file = c
                    .labels
                    .as_ref()
                    .and_then(|l| l.get("com.docker.compose.project.config_files"))
                    .cloned();
                let full_id = c.id.unwrap_or_default();
                let short_id = full_id.chars().take(12).collect::<String>();
                let running = c.state.as_deref() == Some("running");
                let image = c.image.unwrap_or_default();
                let image_id = c
                    .image_id
                    .as_deref()
                    .map(|id| {
                        id.strip_prefix("sha256:")
                            .unwrap_or(id)
                            .chars()
                            .take(12)
                            .collect::<String>()
                    })
                    .filter(|s| !s.is_empty());
                container_map.insert(
                    svc_name,
                    LiveContainerInfo {
                        full_id,
                        short_id,
                        running,
                        image,
                        image_id,
                        config_file,
                    },
                );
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

                let (container_id, image_id, running) = container_map
                    .get(&name)
                    .map(|info| {
                        (
                            Some(info.short_id.clone()),
                            info.image_id.clone(),
                            info.running,
                        )
                    })
                    .unwrap_or((None, None, false));

                services.push(ComposeServiceConfig {
                    name,
                    image,
                    image_id,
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
            path.file_name()
                .and_then(|n| n.to_str())
                .unwrap_or("docker-compose.yml")
        );

        return Json(ComposeResponse {
            app_id,
            compose_path: rel_path,
            editable: true,
            services,
        })
        .into_response();
    }

    // Read-only fallback for external Compose stacks & standalone containers:
    // inspect live containers via Docker API to populate ports, volumes, and env vars.
    if container_map.is_empty() {
        return (
            StatusCode::NOT_FOUND,
            Json(serde_json::json!({ "error": "App not found" })),
        )
            .into_response();
    }

    let mut detected_compose_path: Option<String> = None;
    let mut services = Vec::with_capacity(container_map.len());
    for (
        name,
        LiveContainerInfo {
            full_id,
            short_id,
            running,
            image,
            image_id,
            config_file,
        },
    ) in container_map
    {
        if detected_compose_path.is_none() {
            detected_compose_path = config_file;
        }
        let mut ports = Vec::new();
        let mut volumes = Vec::new();
        let mut environment = Vec::new();

        if let Some(docker) = docker
            && !full_id.is_empty()
            && let Ok(info) = docker.inspect_container(&full_id, None).await
        {
            if let Some(bindings) = info.host_config.and_then(|hc| hc.port_bindings) {
                for (container_proto, host_list) in bindings {
                    let (c_port, proto) = container_proto
                        .split_once('/')
                        .unwrap_or((&container_proto, "tcp"));
                    if let Some(list) = host_list {
                        for b in list {
                            if let Some(host_port) = b.host_port
                                && !host_port.is_empty()
                            {
                                ports.push(super::models::PortMapping {
                                    host: host_port,
                                    container: c_port.to_string(),
                                    protocol: proto.to_string(),
                                });
                            }
                        }
                    }
                }
            }

            if let Some(mounts) = info.mounts {
                for m in mounts {
                    let host = m
                        .source
                        .filter(|s| !s.is_empty())
                        .or(m.name)
                        .unwrap_or_default();
                    let container = m.destination.unwrap_or_default();
                    if !container.is_empty() {
                        volumes.push(super::models::VolumeMapping { host, container });
                    }
                }
            }

            if let Some(envs) = info.config.and_then(|cfg| cfg.env) {
                for item in envs {
                    let (k, v) = item.split_once('=').unwrap_or((&item, ""));
                    environment.push(EnvVar {
                        key: k.to_string(),
                        value: v.to_string(),
                    });
                }
            }
        }

        services.push(ComposeServiceConfig {
            name,
            image,
            image_id,
            ports,
            volumes,
            environment,
            container_id: Some(short_id),
            running,
        });
    }

    let compose_path = detected_compose_path
        .map(|p| format!("{p} (read-only)"))
        .unwrap_or_else(|| "standalone container (read-only)".to_string());

    Json(ComposeResponse {
        app_id,
        compose_path,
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
                apply_service_config(target, svc.ports, svc.volumes, svc.environment);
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
        Ok(out) => (
            StatusCode::OK,
            Json(serde_json::json!({ "ok": true, "output": out })),
        )
            .into_response(),
        Err(e) => (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(serde_json::json!({ "error": e })),
        )
            .into_response(),
    }
}
