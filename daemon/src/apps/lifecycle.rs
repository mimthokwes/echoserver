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

use crate::AppState;

use super::{
    compose::{apply_service_config, find_compose_dir, run_compose},
    models::{AppActionRequest, CreateAppRequest},
};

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
            _ => {
                return (
                    StatusCode::BAD_REQUEST,
                    Json(serde_json::json!({ "error": "Unsupported action" })),
                )
                    .into_response();
            }
        };

        return match res {
            Ok(output) => (
                StatusCode::OK,
                Json(serde_json::json!({ "ok": true, "output": output })),
            )
                .into_response(),
            Err(e) => (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(serde_json::json!({ "error": e })),
            )
                .into_response(),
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
        apply_service_config(&mut svc, body.ports, body.volumes, body.environment);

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
