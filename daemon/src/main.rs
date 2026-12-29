mod apps;
mod auth;
mod config;
mod containers;
mod db;
mod embed;
mod files;
mod settings;
mod system;

use std::{
    net::SocketAddr,
    path::PathBuf,
    sync::{Arc, Mutex},
    time::Instant,
};

use axum::{
    Json, Router,
    extract::{DefaultBodyLimit, Request},
    middleware::{self, Next},
    response::Response,
    routing::{get, patch, post},
};
use bollard::Docker;
use clap::Parser;
use serde::Serialize;
use tokio::sync::broadcast;
use tower_http::{compression::CompressionLayer, cors::CorsLayer};
use tracing_subscriber::{
    EnvFilter,
    fmt::{format::Writer, time::FormatTime},
    layer::SubscriberExt,
    util::SubscriberInitExt,
};

struct LocalTimer;

impl FormatTime for LocalTimer {
    fn format_time(&self, w: &mut Writer<'_>) -> std::fmt::Result {
        write!(w, "{}", chrono::Local::now().format("%Y-%m-%d %H:%M:%S"))
    }
}

use crate::{
    config::AppConfig, containers::DockerStatsHub, db::Db, system::SystemMonitor,
};

#[derive(Clone)]
pub struct AppState {
    pub config: AppConfig,
    pub canonical_data_dir: PathBuf,
    pub db: Db,
    pub jwt_secret: String,
    pub docker: Option<Docker>,
    pub monitor: Arc<Mutex<SystemMonitor>>,
    pub system_tx: broadcast::Sender<Arc<str>>,
    pub docker_stats_hub: DockerStatsHub,
}

#[derive(Serialize)]
struct HealthResponse {
    status: &'static str,
    version: &'static str,
    arch: &'static str,
}

async fn health_handler() -> Json<HealthResponse> {
    Json(HealthResponse {
        status: "ok",
        version: env!("CARGO_PKG_VERSION"),
        arch: std::env::consts::ARCH,
    })
}

async fn access_log(req: Request, next: Next) -> Response {
    let method = req.method().clone();
    let path = req.uri().path().to_string();
    let start = Instant::now();
    let resp = next.run(req).await;
    let status = resp.status().as_u16();
    let ms = start.elapsed().as_millis();
    if path.starts_with("/assets/") || path.starts_with("/icons/") || path.starts_with("/ws/") {
        tracing::debug!("{method} {path} -> {status} ({ms}ms)");
    } else {
        tracing::info!("{method} {path} -> {status} ({ms}ms)");
    }
    resp
}

#[tokio::main]
async fn main() {
    tracing_subscriber::registry()
        .with(
            EnvFilter::try_from_default_env()
                .unwrap_or_else(|_| "echoserverd=info".into()),
        )
        .with(
            tracing_subscriber::fmt::layer()
                .with_timer(LocalTimer)
                .with_target(false)
                .compact(),
        )
        .init();

    let cfg = AppConfig::parse();
    let state_dir = cfg.resolved_state_dir();
    let cache_dir = cfg.resolved_cache_dir();
    let _ = std::fs::create_dir_all(cfg.data_dir.join("Stacks"));
    let _ = std::fs::create_dir_all(cfg.data_dir.join("Downloads"));
    let _ = std::fs::create_dir_all(cfg.data_dir.join("Media"));
    let canonical_data_dir =
        std::fs::canonicalize(&cfg.data_dir).unwrap_or_else(|_| cfg.data_dir.clone());

    migrate_legacy_state_dir(&cfg.data_dir, &state_dir);
    let db = Db::open(&state_dir).expect("failed to initialize database");
    let jwt_secret = db
        .get_or_create_jwt_secret()
        .expect("failed to load jwt secret");
    let docker = Docker::connect_with_local_defaults().ok();
    let docker_stats_hub = DockerStatsHub::spawn(docker.clone());
    let monitor = SystemMonitor::new();
    let (system_tx, _) = broadcast::channel::<Arc<str>>(8);

    let mut state = AppState {
        config: cfg.clone(),
        canonical_data_dir,
        db,
        jwt_secret,
        docker,
        monitor,
        system_tx,
        docker_stats_hub,
    };
    state.system_tx = system::spawn_system_collector(state.clone());

    system::spawn_usb_automount(state.clone());

    let addr: SocketAddr = format!("{}:{}", cfg.host, cfg.port)
        .parse()
        .expect("invalid host/port");

    tracing::info!(
        "Starting EchoServer v{} ({}) on http://{}",
        env!("CARGO_PKG_VERSION"),
        std::env::consts::ARCH,
        addr
    );
    tracing::info!(
        "Data dir: {:?} | Stacks dir: {:?} | State dir: {:?} | Cache dir: {:?}",
        cfg.data_dir,
        cfg.resolved_stacks_dir(),
        state_dir,
        cache_dir
    );

    let public_api = Router::new()
        .route("/health", get(health_handler))
        .route("/auth/status", get(auth::status_handler))
        .route("/auth/register", post(auth::register_handler))
        .route("/auth/login", post(auth::login_handler))
        .route("/auth/logout", post(auth::logout_handler));

    let protected_api = Router::new()
        .route(
            "/me",
            get(|axum::Extension(user): axum::Extension<auth::AuthUser>| async move {
                Json(serde_json::json!({ "username": user.username }))
            }),
        )
        .route("/auth/account", patch(auth::update_account_handler))
        .route("/system/info", get(system::info_handler))
        .route("/system/status", get(system::status_handler))
        .route("/system/storage", get(system::storage_handler))
        .route("/system/check-update", post(settings::check_update_handler))
        .route("/system/apply-update", post(settings::apply_update_handler))
        .route("/system/power", post(settings::power_handler))
        .route(
            "/settings",
            get(settings::get_settings_handler).patch(settings::update_settings_handler),
        )
        .route(
            "/settings/wallpaper",
            post(settings::upload_wallpaper_handler)
                .delete(settings::delete_wallpaper_handler)
                .layer(DefaultBodyLimit::max(25 * 1024 * 1024)),
        )
        .route("/wallpaper", get(settings::serve_wallpaper_handler))
        .route(
            "/apps",
            get(apps::list_apps_handler).post(apps::create_app_handler),
        )
        .route("/apps/images/prune", post(apps::prune_images_handler))
        .route("/apps/{id}/action", post(apps::app_action_handler))
        .route(
            "/apps/{id}/check-update",
            post(apps::check_app_updates_handler),
        )
        .route("/apps/{id}/update", post(apps::start_app_update_handler))
        .route(
            "/apps/{id}/update-status",
            get(apps::app_update_status_handler),
        )
        .route(
            "/apps/{id}/compose",
            get(apps::get_compose_handler).put(apps::update_compose_handler),
        )
        .route("/apps/{id}/meta", axum::routing::put(apps::update_app_meta_handler))
        .route("/files/locations", get(files::locations_handler))
        .route(
            "/files",
            get(files::list_files_handler).delete(files::delete_handler),
        )
        .route("/files/folder", post(files::create_folder_handler))
        .route("/files/file", post(files::create_file_handler))
        .route("/files/upload", post(files::upload_handler).layer(DefaultBodyLimit::max(100 * 1024 * 1024)))
        .route("/files/download", get(files::download_handler))
        .route("/files/preview", get(files::preview_handler))
        .route(
            "/files/content",
            get(files::get_content_handler).put(files::save_content_handler),
        )
        .route("/files/rename", post(files::rename_handler))
        .route("/files/copy", post(files::copy_handler))
        .route("/files/eject", post(files::eject_handler))
        .layer(middleware::from_fn_with_state(
            state.clone(),
            auth::require_auth,
        ));

    let ws_routes = Router::new()
        .route("/system", get(system::ws_handler))
        .route("/docker/stats", get(containers::docker_stats_ws_handler))
        .route("/containers/{id}/logs", get(containers::logs_ws_handler))
        .route("/containers/{id}/exec", get(containers::exec_ws_handler))
        .layer(middleware::from_fn_with_state(
            state.clone(),
            auth::require_auth,
        ));

    let app = Router::new()
        .nest("/api", public_api.merge(protected_api))
        .nest("/ws", ws_routes)
        .fallback(embed::static_handler)
        .with_state(state)
        .layer(CompressionLayer::new())
        .layer(CorsLayer::permissive())
        .layer(middleware::from_fn(access_log));

    let listener = tokio::net::TcpListener::bind(addr)
        .await
        .expect("failed to bind address");

    axum::serve(listener, app)
        .with_graceful_shutdown(shutdown_signal())
        .await
        .expect("server error");
}

async fn shutdown_signal() {
    let _ = tokio::signal::ctrl_c().await;
    tracing::info!("Shutdown signal received, stopping echoserverd...");
}

/// Moves persistent state files from legacy `<data_dir>/.echoserver` into `state_dir` once.
fn migrate_legacy_state_dir(data_dir: &std::path::Path, state_dir: &std::path::Path) {
    let legacy_dir = data_dir.join(".echoserver");
    if legacy_dir == state_dir || !legacy_dir.is_dir() {
        return;
    }
    if state_dir.join("echoserver.db").exists() {
        return;
    }
    if std::fs::create_dir_all(state_dir).is_err() {
        return;
    }

    for name in ["echoserver.db", "echoserver.db-wal", "echoserver.db-shm", "wallpaper.bin"] {
        let src = legacy_dir.join(name);
        if src.is_file() {
            let dst = state_dir.join(name);
            if let Err(e) = move_file_with_fallback(&src, &dst) {
                tracing::warn!("Failed to migrate {:?} to {:?}: {}", src, dst, e);
            }
        }
    }

    let legacy_thumbs = legacy_dir.join("thumbs");
    if legacy_thumbs.is_dir() {
        let _ = std::fs::remove_dir_all(&legacy_thumbs);
    }
    let _ = std::fs::remove_dir(&legacy_dir);
    tracing::info!("Migrated EchoServer state from {:?} to {:?}", legacy_dir, state_dir);
}

fn move_file_with_fallback(src: &std::path::Path, dst: &std::path::Path) -> std::io::Result<()> {
    match std::fs::rename(src, dst) {
        Ok(()) => Ok(()),
        Err(_) => {
            std::fs::copy(src, dst)?;
            std::fs::remove_file(src)?;
            Ok(())
        }
    }
}
