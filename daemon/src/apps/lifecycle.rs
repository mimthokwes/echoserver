use std::{
    collections::{BTreeMap, HashMap},
    path::PathBuf,
    sync::{Mutex, OnceLock},
};

use axum::{
    Json,
    extract::{Path, State},
    http::StatusCode,
    response::{IntoResponse, Response},
};
use bollard::{
    Docker,
    auth::DockerCredentials,
    container::{
        Config as ContainerConfig, CreateContainerOptions, ListContainersOptions,
        NetworkingConfig, RemoveContainerOptions,
    },
    image::{CreateImageOptions, PruneImagesOptions},
    secret::EndpointSettings,
};
use futures_util::{StreamExt, future::join_all};

use crate::AppState;

use super::{
    compose::{
        ComposeTarget, apply_service_config, find_compose_dir, find_compose_file,
        resolve_compose_target_from_labels, run_compose, run_compose_target,
    },
    models::{
        AppActionRequest, AppUpdateCheckResponse, CreateAppRequest, ServiceUpdateStatus,
    },
};

async fn snapshot_app_image_ids(docker: Option<&Docker>, app_id: &str) -> BTreeMap<String, String> {
    let mut map = BTreeMap::new();
    let Some(docker) = docker else {
        return map;
    };
    let Ok(containers) = docker
        .list_containers(Some(ListContainersOptions::<String> {
            all: true,
            ..Default::default()
        }))
        .await
    else {
        return map;
    };

    for c in containers {
        let proj = c
            .labels
            .as_ref()
            .and_then(|l| l.get("com.docker.compose.project"))
            .map(String::as_str);
        let name = c
            .names
            .as_ref()
            .and_then(|n| n.first())
            .map(|s| s.trim_start_matches('/').to_string())
            .unwrap_or_default();

        if proj == Some(app_id) || name == app_id {
            map.insert(name, c.image_id.unwrap_or_default());
        }
    }
    map
}

fn is_valid_service_name(name: &str) -> bool {
    !name.is_empty()
        && !name.starts_with('-')
        && name
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_' || c == '.')
}

async fn pull_image_with_fallback(docker: &Docker, image: &str) -> Result<(), String> {
    let creds = load_docker_credentials(image);
    let mut stream = docker.create_image(
        Some(CreateImageOptions {
            from_image: image,
            ..Default::default()
        }),
        None,
        creds,
    );
    let mut first_err: Option<String> = None;
    while let Some(item) = stream.next().await {
        if let Err(e) = item {
            first_err = Some(e.to_string());
            break;
        }
    }
    let Some(err) = first_err else {
        return Ok(());
    };

    // Retry anonymously in case cached auth was stale for a public image
    let mut retry_stream = docker.create_image(
        Some(CreateImageOptions {
            from_image: image,
            ..Default::default()
        }),
        None,
        None,
    );
    while let Some(item) = retry_stream.next().await {
        if item.is_err() {
            return Err(err);
        }
    }
    Ok(())
}

async fn update_standalone_containers(
    docker: &Docker,
    app_id: &str,
    container_ids: &[String],
    services: &[String],
) -> Result<serde_json::Value, String> {
    let mut updated_names: Vec<String> = Vec::new();
    let mut checked_names: Vec<String> = Vec::new();

    for cid in container_ids {
        let inspect = docker
            .inspect_container(cid, None)
            .await
            .map_err(|e| format!("Failed to inspect container: {e}"))?;

        let cname = inspect
            .name
            .as_deref()
            .unwrap_or("")
            .trim_start_matches('/')
            .to_string();
        if cname.is_empty() {
            continue;
        }
        if !services.is_empty() && !services.iter().any(|s| s == &cname) {
            continue;
        }
        checked_names.push(cname.clone());

        let Some(cfg) = inspect.config else {
            continue;
        };
        let image = cfg.image.clone().unwrap_or_default();
        if image.is_empty() || image.starts_with("sha256:") {
            continue;
        }

        let normalized = normalize_image_ref(&image);
        pull_image_with_fallback(docker, &normalized).await?;

        let new_img_id = docker
            .inspect_image(&normalized)
            .await
            .ok()
            .and_then(|i| i.id);
        if new_img_id.is_some() && new_img_id == inspect.image {
            continue;
        }

        let was_running = inspect
            .state
            .as_ref()
            .and_then(|s| s.running)
            .unwrap_or(false);

        let mut networks_map: std::collections::HashMap<String, EndpointSettings> =
            std::collections::HashMap::new();
        if let Some(ns) = inspect.network_settings
            && let Some(nets) = ns.networks
        {
            for (net_name, ep) in nets {
                networks_map.insert(net_name, ep);
            }
        }
        let networking_config = if networks_map.is_empty() {
            None
        } else {
            Some(NetworkingConfig {
                endpoints_config: networks_map,
            })
        };

        let new_config = ContainerConfig {
            hostname: cfg.hostname,
            domainname: cfg.domainname,
            user: cfg.user,
            attach_stdin: cfg.attach_stdin,
            attach_stdout: cfg.attach_stdout,
            attach_stderr: cfg.attach_stderr,
            exposed_ports: cfg.exposed_ports,
            tty: cfg.tty,
            open_stdin: cfg.open_stdin,
            stdin_once: cfg.stdin_once,
            env: cfg.env,
            cmd: cfg.cmd,
            healthcheck: cfg.healthcheck,
            args_escaped: cfg.args_escaped,
            image: Some(image),
            volumes: cfg.volumes,
            working_dir: cfg.working_dir,
            entrypoint: cfg.entrypoint,
            network_disabled: cfg.network_disabled,
            mac_address: cfg.mac_address,
            on_build: cfg.on_build,
            labels: cfg.labels,
            stop_signal: cfg.stop_signal,
            stop_timeout: cfg.stop_timeout,
            shell: cfg.shell,
            host_config: inspect.host_config,
            networking_config,
        };

        if was_running {
            docker
                .stop_container(cid, None)
                .await
                .map_err(|e| format!("Failed to stop {cname}: {e}"))?;
        }

        docker
            .remove_container(
                cid,
                Some(RemoveContainerOptions {
                    force: true,
                    ..Default::default()
                }),
            )
            .await
            .map_err(|e| format!("Failed to remove old {cname}: {e}"))?;

        let created = docker
            .create_container(
                Some(CreateContainerOptions {
                    name: cname.as_str(),
                    platform: None,
                }),
                new_config,
            )
            .await
            .map_err(|e| format!("Failed to recreate {cname}: {e}"))?;

        if was_running {
            docker
                .start_container::<String>(&created.id, None)
                .await
                .map_err(|e| format!("Failed to start {cname}: {e}"))?;
        }

        updated_names.push(cname);
    }

    let updated = !updated_names.is_empty();
    let label = if !updated_names.is_empty() {
        updated_names.join(", ")
    } else if !checked_names.is_empty() {
        checked_names.join(", ")
    } else {
        app_id.to_string()
    };
    let message = if updated {
        format!("Updated {label}")
    } else {
        format!("{label} is already up to date")
    };

    Ok(serde_json::json!({
        "ok": true,
        "updated": updated,
        "message": message,
    }))
}

async fn update_compose_stack(
    docker: Option<&Docker>,
    app_id: &str,
    target: &ComposeTarget,
    services: &[String],
) -> Result<serde_json::Value, String> {
    for svc in services {
        if !is_valid_service_name(svc) {
            return Err(format!("Invalid service name: {svc}"));
        }
    }

    let before = snapshot_app_image_ids(docker, app_id).await;

    let mut pull_args = vec!["pull"];
    for svc in services {
        pull_args.push(svc.as_str());
    }
    let pull_out = run_compose_target(target, &pull_args).await?;

    let mut up_args = vec!["up", "-d"];
    for svc in services {
        up_args.push(svc.as_str());
    }
    let up_out = run_compose_target(target, &up_args).await?;

    let after = snapshot_app_image_ids(docker, app_id).await;

    let lower_pull = pull_out.to_lowercase();
    let lower_up = up_out.to_lowercase();
    let updated = before != after
        || lower_pull.contains("downloaded newer image")
        || lower_pull.contains("pulled")
        || lower_up.contains("recreated")
        || lower_up.contains("created")
        || lower_up.contains("started");

    let target_label = if services.is_empty() {
        app_id.to_string()
    } else {
        services.join(", ")
    };

    let message = if updated {
        format!("Updated {target_label}")
    } else {
        format!("{target_label} is already up to date")
    };

    let output = match (pull_out.trim(), up_out.trim()) {
        ("", "") => String::new(),
        (a, "") => a.to_string(),
        ("", b) => b.to_string(),
        (a, b) => format!("{a}\n{b}"),
    };

    Ok(serde_json::json!({
        "ok": true,
        "updated": updated,
        "message": message,
        "output": output,
    }))
}

fn normalize_image_ref(image: &str) -> String {
    let last_segment = image.rsplit('/').next().unwrap_or(image);
    if last_segment.contains(':') || image.contains('@') {
        image.to_string()
    } else {
        format!("{image}:latest")
    }
}

fn extract_registry_host(image: &str) -> &str {
    let first = image.split('/').next().unwrap_or("");
    if image.contains('/') && (first.contains('.') || first.contains(':') || first == "localhost") {
        first
    } else {
        "https://index.docker.io/v1/"
    }
}

fn load_docker_credentials(image: &str) -> Option<DockerCredentials> {
    let host = extract_registry_host(image);
    let mut candidates: Vec<PathBuf> = Vec::new();
    if let Ok(dir) = std::env::var("DOCKER_CONFIG") {
        candidates.push(PathBuf::from(dir).join("config.json"));
    }
    if let Ok(home) = std::env::var("HOME") {
        candidates.push(PathBuf::from(home).join(".docker/config.json"));
    }
    candidates.push(PathBuf::from("/root/.docker/config.json"));

    for path in candidates {
        let Ok(raw) = std::fs::read_to_string(&path) else {
            continue;
        };
        let Ok(json) = serde_json::from_str::<serde_json::Value>(&raw) else {
            continue;
        };
        let Some(auths) = json.get("auths").and_then(|v| v.as_object()) else {
            continue;
        };
        let entry = auths.get(host).or_else(|| {
            if host == "https://index.docker.io/v1/" {
                auths.get("docker.io")
            } else {
                None
            }
        });
        if let Some(auth_str) = entry
            .and_then(|e| e.get("auth"))
            .and_then(|v| v.as_str())
            .filter(|s| !s.is_empty())
        {
            return Some(DockerCredentials {
                auth: Some(auth_str.to_string()),
                serveraddress: Some(host.to_string()),
                ..Default::default()
            });
        }
    }
    None
}

async fn check_single_service_update(
    docker: &Docker,
    service: String,
    container_name: String,
    image: String,
    running_image_id: Option<String>,
) -> ServiceUpdateStatus {
    if image.is_empty() || image.starts_with("sha256:") {
        return ServiceUpdateStatus {
            service,
            container_name,
            image,
            current_digest: None,
            latest_digest: None,
            has_update: false,
            status: "local_only".to_string(),
            error: None,
        };
    }

    if image.contains("@sha256:") {
        let digest = image.split_once('@').map(|(_, d)| d.to_string());
        return ServiceUpdateStatus {
            service,
            container_name,
            image,
            current_digest: digest.clone(),
            latest_digest: digest,
            has_update: false,
            status: "up_to_date".to_string(),
            error: None,
        };
    }

    let normalized = normalize_image_ref(&image);
    let local_inspect = match docker.inspect_image(&normalized).await {
        Ok(info) => Some(info),
        Err(_) => docker.inspect_image(&image).await.ok(),
    };

    if let Some(ref running_id) = running_image_id
        && let Some(ref local_info) = local_inspect
        && let Some(ref local_id) = local_info.id
        && !running_id.is_empty()
        && local_id != running_id
    {
        return ServiceUpdateStatus {
            service,
            container_name,
            image,
            current_digest: Some(running_id.clone()),
            latest_digest: Some(local_id.clone()),
            has_update: true,
            status: "update_available".to_string(),
            error: None,
        };
    }

    let local_digests: Vec<String> = local_inspect
        .and_then(|info| info.repo_digests)
        .unwrap_or_default()
        .into_iter()
        .filter_map(|rd| rd.split_once('@').map(|(_, d)| d.to_string()))
        .collect();
    let current_digest = local_digests.first().cloned();

    let creds = load_docker_credentials(&normalized);
    let dist_res = match docker.inspect_registry_image(&normalized, creds).await {
        Ok(d) => Ok(d),
        Err(first_err) => {
            // Retry anonymously in case cached auth was stale for a public image
            match docker.inspect_registry_image(&normalized, None).await {
                Ok(d) => Ok(d),
                Err(_) => Err(first_err),
            }
        }
    };

    match dist_res {
        Ok(dist) => {
            let latest_digest = dist.descriptor.digest;
            let Some(ref latest) = latest_digest else {
                return ServiceUpdateStatus {
                    service,
                    container_name,
                    image,
                    current_digest,
                    latest_digest: None,
                    has_update: false,
                    status: "error".to_string(),
                    error: Some("Registry returned no digest".to_string()),
                };
            };

            if local_digests.is_empty() {
                ServiceUpdateStatus {
                    service,
                    container_name,
                    image,
                    current_digest: None,
                    latest_digest: Some(latest.clone()),
                    has_update: false,
                    status: "local_only".to_string(),
                    error: None,
                }
            } else if local_digests.iter().any(|d| d == latest) {
                ServiceUpdateStatus {
                    service,
                    container_name,
                    image,
                    current_digest,
                    latest_digest: Some(latest.clone()),
                    has_update: false,
                    status: "up_to_date".to_string(),
                    error: None,
                }
            } else {
                ServiceUpdateStatus {
                    service,
                    container_name,
                    image,
                    current_digest,
                    latest_digest: Some(latest.clone()),
                    has_update: true,
                    status: "update_available".to_string(),
                    error: None,
                }
            }
        }
        Err(e) => ServiceUpdateStatus {
            service,
            container_name,
            image,
            current_digest,
            latest_digest: None,
            has_update: false,
            status: "error".to_string(),
            error: Some(e.to_string()),
        },
    }
}

#[derive(Debug, Clone, serde::Serialize)]
pub struct AppUpdateJob {
    pub status: String,
    pub stage: Option<String>,
    pub updated: bool,
    pub message: Option<String>,
    pub error: Option<String>,
}

static APP_UPDATE_JOBS: OnceLock<Mutex<HashMap<String, AppUpdateJob>>> = OnceLock::new();

fn set_update_job(app_id: &str, job: AppUpdateJob) {
    let map = APP_UPDATE_JOBS.get_or_init(|| Mutex::new(HashMap::new()));
    if let Ok(mut guard) = map.lock() {
        guard.insert(app_id.to_string(), job);
    }
}

fn get_update_job(app_id: &str) -> Option<AppUpdateJob> {
    let map = APP_UPDATE_JOBS.get_or_init(|| Mutex::new(HashMap::new()));
    map.lock().ok().and_then(|g| g.get(app_id).cloned())
}

#[derive(serde::Deserialize)]
pub struct StartAppUpdateRequest {
    #[serde(default)]
    pub services: Vec<String>,
}

pub async fn start_app_update_handler(
    State(state): State<AppState>,
    Path(app_id): Path<String>,
    Json(body): Json<StartAppUpdateRequest>,
) -> Response {
    if let Some(existing) = get_update_job(&app_id)
        && existing.status == "running"
    {
        return (StatusCode::ACCEPTED, Json(existing)).into_response();
    }

    for svc in &body.services {
        if !is_valid_service_name(svc) {
            return (
                StatusCode::BAD_REQUEST,
                Json(serde_json::json!({ "error": format!("Invalid service name: {svc}") })),
            )
                .into_response();
        }
    }

    let initial = AppUpdateJob {
        status: "running".to_string(),
        stage: Some("Pulling selected images...".to_string()),
        updated: false,
        message: None,
        error: None,
    };
    set_update_job(&app_id, initial.clone());

    let services = body.services;
    tokio::spawn(async move {
        let stacks_dir = state.config.resolved_stacks_dir();
        let compose_dir = find_compose_dir(&stacks_dir, &app_id);

        let res = if let Some(dir) = compose_dir {
            let target = ComposeTarget {
                project: None,
                working_dir: dir,
                config_files: Vec::new(),
            };
            update_compose_stack(state.docker.as_ref(), &app_id, &target, &services).await
        } else if let Some(ref docker) = state.docker {
            let containers = docker
                .list_containers(Some(ListContainersOptions::<String> {
                    all: true,
                    ..Default::default()
                }))
                .await
                .unwrap_or_default();

            let mut external_compose: Option<ComposeTarget> = None;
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
                .filter_map(|c| {
                    if external_compose.is_none()
                        && let Some(labels) = c.labels.as_ref()
                    {
                        external_compose = resolve_compose_target_from_labels(labels);
                    }
                    c.id
                })
                .collect();

            if matching.is_empty() {
                Err("App or container not found".to_string())
            } else if let Some(target) = external_compose {
                update_compose_stack(Some(docker), &app_id, &target, &services).await
            } else {
                update_standalone_containers(docker, &app_id, &matching, &services).await
            }
        } else {
            Err("Docker daemon unavailable".to_string())
        };

        match res {
            Ok(payload) => {
                let updated = payload
                    .get("updated")
                    .and_then(|v| v.as_bool())
                    .unwrap_or(false);
                let message = payload
                    .get("message")
                    .and_then(|v| v.as_str())
                    .map(String::from);
                set_update_job(
                    &app_id,
                    AppUpdateJob {
                        status: "done".to_string(),
                        stage: None,
                        updated,
                        message,
                        error: None,
                    },
                );
            }
            Err(e) => {
                set_update_job(
                    &app_id,
                    AppUpdateJob {
                        status: "error".to_string(),
                        stage: None,
                        updated: false,
                        message: None,
                        error: Some(e),
                    },
                );
            }
        }
    });

    (StatusCode::ACCEPTED, Json(initial)).into_response()
}

pub async fn app_update_status_handler(Path(app_id): Path<String>) -> Response {
    match get_update_job(&app_id) {
        Some(job) => (StatusCode::OK, Json(job)).into_response(),
        None => (
            StatusCode::OK,
            Json(AppUpdateJob {
                status: "idle".to_string(),
                stage: None,
                updated: false,
                message: None,
                error: None,
            }),
        )
            .into_response(),
    }
}

pub async fn check_app_updates_handler(
    State(state): State<AppState>,
    Path(app_id): Path<String>,
) -> Response {
    let Some(ref docker) = state.docker else {
        return (
            StatusCode::SERVICE_UNAVAILABLE,
            Json(serde_json::json!({ "error": "Docker daemon unavailable" })),
        )
            .into_response();
    };

    let stacks_dir = state.config.resolved_stacks_dir();
    let local_compose = find_compose_file(&stacks_dir, &app_id);
    let mut has_compose = local_compose.is_some();
    let mut external_compose: Option<ComposeTarget> = None;

    let containers = docker
        .list_containers(Some(ListContainersOptions::<String> {
            all: true,
            ..Default::default()
        }))
        .await
        .unwrap_or_default();

    let mut seen_services: BTreeMap<String, (String, String, Option<String>)> = BTreeMap::new();
    for c in containers {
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
            if let Some(labels) = c.labels.as_ref()
                && let Some(target) = resolve_compose_target_from_labels(labels)
            {
                has_compose = true;
                if external_compose.is_none() {
                    external_compose = Some(target);
                }
            }
            let svc = c
                .labels
                .as_ref()
                .and_then(|l| l.get("com.docker.compose.service"))
                .cloned()
                .unwrap_or_else(|| cname.clone());
            let image = c.image.unwrap_or_default();
            let image_id = c.image_id.filter(|s| !s.is_empty());
            seen_services.entry(svc).or_insert((cname, image, image_id));
        }
    }

    let mut compose_files: Vec<PathBuf> = Vec::new();
    if let Some(path) = local_compose {
        compose_files.push(path);
    } else if let Some(ref target) = external_compose {
        if !target.config_files.is_empty() {
            compose_files.extend(target.config_files.iter().cloned());
        } else {
            for fname in [
                "docker-compose.yml",
                "docker-compose.yaml",
                "compose.yml",
                "compose.yaml",
            ] {
                let p = target.working_dir.join(fname);
                if p.is_file() {
                    compose_files.push(p);
                    break;
                }
            }
        }
    }

    for path in compose_files {
        if let Ok(raw) = std::fs::read_to_string(&path)
            && let Ok(doc) = serde_yaml::from_str::<serde_yaml::Value>(&raw)
            && let Some(svcs) = doc.get("services").and_then(|v| v.as_mapping())
        {
            for (k, v) in svcs {
                if let Some(name) = k.as_str() {
                    let img = v
                        .get("image")
                        .and_then(|x| x.as_str())
                        .unwrap_or_default()
                        .to_string();
                    if let Some(existing) = seen_services.get_mut(name) {
                        if (existing.1.is_empty() || existing.1.starts_with("sha256:"))
                            && !img.is_empty()
                        {
                            existing.1 = img;
                        }
                    } else {
                        seen_services.insert(name.to_string(), (name.to_string(), img, None));
                    }
                }
            }
        }
    }

    if seen_services.is_empty() {
        return (
            StatusCode::NOT_FOUND,
            Json(serde_json::json!({ "error": "App or container not found" })),
        )
            .into_response();
    }

    let checks = seen_services.into_iter().map(
        |(service, (container_name, image, running_image_id))| {
            check_single_service_update(docker, service, container_name, image, running_image_id)
        },
    );
    let services = join_all(checks).await;

    (
        StatusCode::OK,
        Json(AppUpdateCheckResponse {
            app_id,
            has_compose,
            services,
        }),
    )
        .into_response()
}

pub async fn app_action_handler(
    State(state): State<AppState>,
    Path(app_id): Path<String>,
    Json(body): Json<AppActionRequest>,
) -> Response {
    let stacks_dir = state.config.resolved_stacks_dir();
    let compose_dir = find_compose_dir(&stacks_dir, &app_id);

    if let Some(dir) = compose_dir {
        if body.action == "update" {
            let target = ComposeTarget {
                project: None,
                working_dir: dir,
                config_files: Vec::new(),
            };
            return match update_compose_stack(
                state.docker.as_ref(),
                &app_id,
                &target,
                &body.services,
            )
            .await
            {
                Ok(payload) => (StatusCode::OK, Json(payload)).into_response(),
                Err(e) => (
                    StatusCode::INTERNAL_SERVER_ERROR,
                    Json(serde_json::json!({ "error": e })),
                )
                    .into_response(),
            };
        }

        let res = match body.action.as_str() {
            "start" => run_compose(&dir, &["up", "-d"]).await,
            "stop" => run_compose(&dir, &["stop"]).await,
            "restart" => run_compose(&dir, &["restart"]).await,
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

    // Fallback: standalone container(s) via shared Bollard client
    let Some(ref docker) = state.docker else {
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

    let mut external_compose: Option<ComposeTarget> = None;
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
        .filter_map(|c| {
            if external_compose.is_none()
                && let Some(labels) = c.labels.as_ref()
            {
                external_compose = resolve_compose_target_from_labels(labels);
            }
            c.id
        })
        .collect();

    if matching.is_empty() {
        return (
            StatusCode::NOT_FOUND,
            Json(serde_json::json!({ "error": "App or container not found" })),
        )
            .into_response();
    }

    if body.action == "update" {
        let res = if let Some(target) = external_compose {
            update_compose_stack(Some(docker), &app_id, &target, &body.services).await
        } else {
            update_standalone_containers(docker, &app_id, &matching, &body.services).await
        };

        return match res {
            Ok(payload) => (StatusCode::OK, Json(payload)).into_response(),
            Err(e) => (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(serde_json::json!({ "error": e })),
            )
                .into_response(),
        };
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

/// Prune unused (dangling) Docker images, equivalent to `docker image prune -f`.
pub async fn prune_images_handler(State(state): State<AppState>) -> impl IntoResponse {
    let Some(ref docker) = state.docker else {
        return (
            StatusCode::SERVICE_UNAVAILABLE,
            Json(serde_json::json!({ "error": "Docker daemon is not available" })),
        )
            .into_response();
    };

    match docker.prune_images(None::<PruneImagesOptions<String>>).await {
        Ok(res) => {
            let deleted_count = res
                .images_deleted
                .as_ref()
                .map(|items| items.iter().filter(|item| item.deleted.is_some()).count())
                .unwrap_or(0);
            let reclaimed_bytes = res.space_reclaimed.unwrap_or(0).max(0) as u64;
            (
                StatusCode::OK,
                Json(serde_json::json!({
                    "ok": true,
                    "deleted_count": deleted_count,
                    "reclaimed_bytes": reclaimed_bytes,
                })),
            )
                .into_response()
        }
        Err(e) => (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(serde_json::json!({ "error": format!("Failed to prune images: {e}") })),
        )
            .into_response(),
    }
}
