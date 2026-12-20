use std::collections::BTreeMap;

use axum::{
    Json,
    extract::{Path, State},
    http::StatusCode,
    response::{IntoResponse, Response},
};
use bollard::{Docker, container::ListContainersOptions};

use crate::AppState;

use super::{
    compose::{
        apply_service_config, find_compose_file, parse_port_str, parse_volume_str, run_compose,
    },
    models::{ComposeResponse, ComposeServiceConfig, EnvVar, UpdateComposeRequest},
};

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
