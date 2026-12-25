use std::{
    collections::{BTreeMap, HashMap},
    path::{Path, PathBuf},
    sync::{Mutex, OnceLock},
    time::UNIX_EPOCH,
};

use axum::{Json, extract::State, response::IntoResponse};
use bollard::container::ListContainersOptions;

use crate::AppState;

use super::{
    compose::resolve_compose_target_from_labels,
    models::{AppSummary, AppsListResponse, ContainerSummary},
};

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
    s.chars().take(2).collect::<String>().to_uppercase()
}

static COMPOSE_IMAGES_CACHE: OnceLock<Mutex<HashMap<PathBuf, (u64, u64, Vec<String>)>>> =
    OnceLock::new();

fn read_compose_images_cached(fpath: &Path) -> Vec<String> {
    let Ok(meta) = std::fs::metadata(fpath) else {
        return Vec::new();
    };
    let mtime = meta
        .modified()
        .ok()
        .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
        .map(|d| d.as_secs())
        .unwrap_or(0);
    let len = meta.len();

    let cache = COMPOSE_IMAGES_CACHE.get_or_init(|| Mutex::new(HashMap::new()));
    if let Ok(guard) = cache.lock()
        && let Some((c_mtime, c_len, imgs)) = guard.get(fpath)
        && *c_mtime == mtime
        && *c_len == len
    {
        return imgs.clone();
    }

    let mut imgs = Vec::new();
    if let Ok(raw) = std::fs::read_to_string(fpath)
        && let Ok(doc) = serde_yaml::from_str::<serde_yaml::Value>(&raw)
        && let Some(svcs) = doc.get("services").and_then(|v| v.as_mapping())
    {
        for (_, svc) in svcs {
            if let Some(img) = svc.get("image").and_then(|x| x.as_str()) {
                let s = img.to_string();
                if !imgs.contains(&s) {
                    imgs.push(s);
                }
            }
        }
    }

    if let Ok(mut guard) = cache.lock() {
        guard.insert(fpath.to_path_buf(), (mtime, len, imgs.clone()));
    }
    imgs
}

pub async fn list_apps_handler(State(state): State<AppState>) -> impl IntoResponse {
    let stacks_dir = state.config.resolved_stacks_dir();
    let mut grouped: BTreeMap<String, AppSummary> = BTreeMap::new();
    let mut containers_list: Vec<ContainerSummary> = Vec::new();
    let mut docker_available = false;
    let mut total_containers = 0usize;
    let mut running_containers = 0usize;

    // 1. Scan stacks directory for compose projects (cached by mtime + size)
    let stacks_clone = stacks_dir.clone();
    let scanned = tokio::task::spawn_blocking(move || {
        let mut items: Vec<(String, Vec<String>)> = Vec::new();
        if let Ok(entries) = std::fs::read_dir(&stacks_clone) {
            for entry in entries.flatten() {
                let path = entry.path();
                if path.is_dir()
                    && (path.join("docker-compose.yml").exists()
                        || path.join("docker-compose.yaml").exists()
                        || path.join("compose.yml").exists()
                        || path.join("compose.yaml").exists())
                    && let Some(name) = path.file_name().and_then(|n| n.to_str())
                {
                    let mut images = Vec::new();
                    for fname in [
                        "docker-compose.yml",
                        "docker-compose.yaml",
                        "compose.yml",
                        "compose.yaml",
                    ] {
                        let fpath = path.join(fname);
                        if fpath.exists() {
                            for s in read_compose_images_cached(&fpath) {
                                if !images.contains(&s) {
                                    images.push(s);
                                }
                            }
                        }
                    }
                    items.push((name.to_string(), images));
                }
            }
        }
        items
    })
    .await
    .unwrap_or_default();

    for (id, images) in scanned {
        grouped.insert(
            id.clone(),
            AppSummary {
                id: id.clone(),
                name: id.clone(),
                icon_url: None,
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

    // 2. Query Docker daemon via shared Bollard client
    if let Some(ref docker) = state.docker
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
            let container_name = c
                .names
                .as_ref()
                .and_then(|n| n.first())
                .map(|s| s.trim_start_matches('/').to_string())
                .unwrap_or_else(|| "container".to_string());
            let project = labels
                .and_then(|l| l.get("com.docker.compose.project"))
                .cloned()
                .unwrap_or_else(|| container_name.clone());

            let port = c
                .ports
                .as_ref()
                .and_then(|ports| ports.iter().find_map(|p| p.public_port));

            let image = c.image.clone().unwrap_or_default();
            let state_str = c.state.clone().unwrap_or_else(|| "unknown".to_string());
            containers_list.push(ContainerSummary {
                id: c.id.clone().unwrap_or_else(|| container_name.clone()),
                name: container_name,
                app_id: project.clone(),
                image: image.clone(),
                state: state_str,
                running: is_running,
                port,
            });

            let has_external_compose = labels
                .and_then(resolve_compose_target_from_labels)
                .is_some();

            let entry = grouped.entry(project.clone()).or_insert_with(|| AppSummary {
                id: project.clone(),
                name: project.clone(),
                icon_url: None,
                initials: make_initials(&project),
                color: pick_color(&project),
                running_count: 0,
                total_count: 0,
                url_port: None,
                has_compose: has_external_compose,
                images: Vec::new(),
            });

            if has_external_compose {
                entry.has_compose = true;
            }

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

    let app_meta = state.db.get_all_app_meta();
    let apps: Vec<AppSummary> = grouped
        .into_values()
        .map(|mut app| {
            if let Some(meta) = app_meta.get(&app.id) {
                if let Some(title) = meta.title.as_deref().filter(|s| !s.is_empty()) {
                    app.name = title.to_string();
                    app.initials = make_initials(title);
                }
                if let Some(icon) = meta.icon_url.as_deref().filter(|s| !s.is_empty()) {
                    app.icon_url = Some(icon.to_string());
                }
            }
            app
        })
        .collect();
    let total_apps = apps.len();

    containers_list.sort_by(|a, b| b.running.cmp(&a.running).then_with(|| a.name.cmp(&b.name)));

    Json(AppsListResponse {
        apps,
        containers: containers_list,
        total_apps,
        running_containers,
        total_containers,
        docker_available,
    })
}
