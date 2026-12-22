use axum::{
    Json,
    extract::{Multipart, State},
    http::{StatusCode, header},
    response::{IntoResponse, Response},
};
use serde::{Deserialize, Serialize};
use tokio::process::Command;

use crate::AppState;

#[derive(Serialize)]
pub struct SettingsResponse {
    pub show_search_bar: bool,
    pub webui_port: u16,
    pub has_wallpaper: bool,
    pub wallpaper_preset: String,
    pub wallpaper_opacity: u8,
    pub card_blur: u8,
    pub automount_usb: bool,
    pub version: &'static str,
}

#[derive(Deserialize)]
pub struct UpdateSettingsRequest {
    pub show_search_bar: Option<bool>,
    pub webui_port: Option<u16>,
    pub wallpaper_preset: Option<String>,
    pub wallpaper_opacity: Option<u8>,
    pub card_blur: Option<u8>,
    pub automount_usb: Option<bool>,
}

#[derive(Deserialize)]
pub struct PowerRequest {
    pub action: String,
    #[serde(default)]
    pub password: String,
}

fn read_settings(state: &AppState) -> SettingsResponse {
    let show_search_bar = state
        .db
        .get_setting("show_search_bar")
        .map(|v| v != "false")
        .unwrap_or(true);
    let webui_port = state
        .db
        .get_setting("webui_port")
        .and_then(|v| v.parse::<u16>().ok())
        .unwrap_or(state.config.port);
    let has_wallpaper = state.config.resolved_state_dir().join("wallpaper.bin").exists();
    let wallpaper_preset = state
        .db
        .get_setting("wallpaper_preset")
        .filter(|v| matches!(v.as_str(), "wallpaper0" | "wallpaper1" | "custom" | "none"))
        .unwrap_or_else(|| {
            if has_wallpaper {
                "custom".to_string()
            } else {
                "wallpaper0".to_string()
            }
        });
    let wallpaper_opacity = state
        .db
        .get_setting("wallpaper_opacity")
        .and_then(|v| v.parse::<u8>().ok())
        .unwrap_or(72);
    let card_blur = state
        .db
        .get_setting("card_blur")
        .and_then(|v| v.parse::<u8>().ok())
        .unwrap_or(4);
    let automount_usb = state
        .db
        .get_setting("automount_usb")
        .map(|v| v != "false")
        .unwrap_or(true);

    SettingsResponse {
        show_search_bar,
        webui_port,
        has_wallpaper,
        wallpaper_preset,
        wallpaper_opacity,
        card_blur,
        automount_usb,
        version: env!("CARGO_PKG_VERSION"),
    }
}

pub async fn get_settings_handler(State(state): State<AppState>) -> impl IntoResponse {
    Json(read_settings(&state))
}

pub async fn update_settings_handler(
    State(state): State<AppState>,
    Json(body): Json<UpdateSettingsRequest>,
) -> Response {
    if let Some(v) = body.show_search_bar
        && let Err(e) = state
            .db
            .set_setting("show_search_bar", if v { "true" } else { "false" })
    {
        return (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(serde_json::json!({ "error": e })),
        )
            .into_response();
    }
    if let Some(p) = body.webui_port
        && let Err(e) = state.db.set_setting("webui_port", &p.to_string())
    {
        return (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(serde_json::json!({ "error": e })),
        )
            .into_response();
    }
    if let Some(ref preset) = body.wallpaper_preset {
        if !matches!(
            preset.as_str(),
            "wallpaper0" | "wallpaper1" | "custom" | "none"
        ) {
            return (
                StatusCode::BAD_REQUEST,
                Json(serde_json::json!({ "error": "Invalid wallpaper preset" })),
            )
                .into_response();
        }
        if let Err(e) = state.db.set_setting("wallpaper_preset", preset) {
            return (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(serde_json::json!({ "error": e })),
            )
                .into_response();
        }
    }
    if let Some(op) = body.wallpaper_opacity {
        let clamped = op.clamp(20, 95);
        if let Err(e) = state.db.set_setting("wallpaper_opacity", &clamped.to_string()) {
            return (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(serde_json::json!({ "error": e })),
            )
                .into_response();
        }
    }
    if let Some(blur) = body.card_blur {
        let clamped = blur.min(24);
        if let Err(e) = state.db.set_setting("card_blur", &clamped.to_string()) {
            return (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(serde_json::json!({ "error": e })),
            )
                .into_response();
        }
    }
    if let Some(v) = body.automount_usb
        && let Err(e) = state
            .db
            .set_setting("automount_usb", if v { "true" } else { "false" })
    {
        return (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(serde_json::json!({ "error": e })),
        )
            .into_response();
    }

    Json(read_settings(&state)).into_response()
}

pub async fn upload_wallpaper_handler(
    State(state): State<AppState>,
    mut multipart: Multipart,
) -> Response {
    while let Ok(Some(field)) = multipart.next_field().await {
        let name = field.name().unwrap_or_default().to_string();
        if name != "file" {
            continue;
        }
        let content_type = field
            .content_type()
            .unwrap_or("image/png")
            .to_string();
        if !content_type.starts_with("image/") {
            return (
                StatusCode::BAD_REQUEST,
                Json(serde_json::json!({ "error": "Only image files are supported" })),
            )
                .into_response();
        }
        let Ok(bytes) = field.bytes().await else {
            return (
                StatusCode::BAD_REQUEST,
                Json(serde_json::json!({ "error": "Failed to read uploaded image" })),
            )
                .into_response();
        };
        if bytes.len() > 15 * 1024 * 1024 {
            return (
                StatusCode::PAYLOAD_TOO_LARGE,
                Json(serde_json::json!({ "error": "Wallpaper must be under 15 MB" })),
            )
                .into_response();
        }

        let target = state.config.resolved_state_dir().join("wallpaper.bin");
        if let Err(e) = tokio::fs::write(&target, &bytes).await {
            return (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(serde_json::json!({ "error": format!("Failed to save wallpaper: {e}") })),
            )
                .into_response();
        }
        let _ = state.db.set_setting("wallpaper_mime", &content_type);
        let _ = state.db.set_setting("wallpaper_preset", "custom");
        return Json(read_settings(&state)).into_response();
    }

    (
        StatusCode::BAD_REQUEST,
        Json(serde_json::json!({ "error": "Missing file field" })),
    )
        .into_response()
}

pub async fn delete_wallpaper_handler(State(state): State<AppState>) -> impl IntoResponse {
    let target = state.config.resolved_state_dir().join("wallpaper.bin");
    let _ = tokio::fs::remove_file(target).await;
    let _ = state.db.set_setting("wallpaper_preset", "wallpaper0");
    Json(read_settings(&state))
}

pub async fn serve_wallpaper_handler(
    State(state): State<AppState>,
    headers: axum::http::HeaderMap,
) -> Response {
    let target = state.config.resolved_state_dir().join("wallpaper.bin");
    let Ok(meta) = tokio::fs::metadata(&target).await else {
        return StatusCode::NOT_FOUND.into_response();
    };
    let mtime = meta
        .modified()
        .ok()
        .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
        .map(|d| d.as_secs())
        .unwrap_or(0);
    let etag = format!("\"{:x}-{:x}\"", meta.len(), mtime);

    if headers
        .get(header::IF_NONE_MATCH)
        .and_then(|v| v.to_str().ok())
        .is_some_and(|v| v == etag)
    {
        return (
            StatusCode::NOT_MODIFIED,
            [
                (header::ETAG, etag),
                (header::CACHE_CONTROL, "private, no-cache".to_string()),
            ],
        )
            .into_response();
    }

    let Ok(bytes) = tokio::fs::read(&target).await else {
        return StatusCode::NOT_FOUND.into_response();
    };
    let mime = state
        .db
        .get_setting("wallpaper_mime")
        .unwrap_or_else(|| "image/png".to_string());

    (
        StatusCode::OK,
        [
            (header::CONTENT_TYPE, mime),
            (header::ETAG, etag),
            (header::CACHE_CONTROL, "private, no-cache".to_string()),
        ],
        bytes,
    )
        .into_response()
}

fn parse_semver(v: &str) -> (u64, u64, u64) {
    let clean = v.trim().trim_start_matches('v');
    let mut parts = clean.split('.').map(|p| p.parse::<u64>().unwrap_or(0));
    (
        parts.next().unwrap_or(0),
        parts.next().unwrap_or(0),
        parts.next().unwrap_or(0),
    )
}

static UPDATE_CACHE: std::sync::OnceLock<
    tokio::sync::Mutex<Option<(std::time::Instant, serde_json::Value)>>,
> = std::sync::OnceLock::new();

pub async fn check_update_handler() -> impl IntoResponse {
    let cache = UPDATE_CACHE.get_or_init(|| tokio::sync::Mutex::new(None));
    {
        let guard = cache.lock().await;
        if let Some((checked_at, cached)) = &*guard
            && checked_at.elapsed() < std::time::Duration::from_secs(60)
        {
            return (StatusCode::OK, Json(cached.clone())).into_response();
        }
    }

    let current = env!("CARGO_PKG_VERSION");
    let output = Command::new("curl")
        .args([
            "-fsSL",
            "--max-time",
            "8",
            "-H",
            "Accept: application/vnd.github+json",
            "-H",
            "User-Agent: echoserverd",
            "https://api.github.com/repos/mimthokwes/echoserver/releases/latest",
        ])
        .output()
        .await;

    if let Ok(out) = output
        && out.status.success()
        && let Ok(json) = serde_json::from_slice::<serde_json::Value>(&out.stdout)
        && let Some(tag) = json.get("tag_name").and_then(|v| v.as_str())
    {
        let latest = tag.trim_start_matches('v');
        let up_to_date = parse_semver(latest) <= parse_semver(current);
        let release_url = json
            .get("html_url")
            .and_then(|v| v.as_str())
            .unwrap_or("https://github.com/mimthokwes/echoserver/releases/latest");
        let payload = serde_json::json!({
            "current_version": current,
            "latest_version": latest,
            "up_to_date": up_to_date,
            "release_url": release_url
        });
        {
            let mut guard = cache.lock().await;
            *guard = Some((std::time::Instant::now(), payload.clone()));
        }
        return (StatusCode::OK, Json(payload)).into_response();
    }

    (
        StatusCode::BAD_GATEWAY,
        Json(serde_json::json!({
            "error": "Failed to reach GitHub releases",
            "current_version": current,
            "latest_version": current,
            "up_to_date": true
        })),
    )
        .into_response()
}

pub async fn apply_update_handler() -> Response {
    let bin_name = match std::env::consts::ARCH {
        "aarch64" => "echoserverd-linux-arm64",
        "x86_64" => "echoserverd-linux-amd64",
        other => {
            return (
                StatusCode::BAD_REQUEST,
                Json(serde_json::json!({ "error": format!("Unsupported arch: {other}") })),
            )
                .into_response();
        }
    };

    let exe_path = match std::env::current_exe() {
        Ok(p) => p,
        Err(err) => {
            return (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(serde_json::json!({ "error": format!("Cannot locate binary: {err}") })),
            )
                .into_response();
        }
    };

    let tmp_path = std::path::PathBuf::from("/tmp/echoserverd.new");
    let download_url =
        format!("https://github.com/mimthokwes/echoserver/releases/latest/download/{bin_name}");

    let dl = Command::new("curl")
        .args([
            "-fsSL",
            "--max-time",
            "120",
            "-o",
            tmp_path.to_str().unwrap_or("/tmp/echoserverd.new"),
            &download_url,
        ])
        .output()
        .await;

    match dl {
        Ok(out) if out.status.success() => {}
        Ok(out) => {
            let msg = String::from_utf8_lossy(&out.stderr);
            return (
                StatusCode::BAD_GATEWAY,
                Json(serde_json::json!({ "error": format!("Download failed: {msg}") })),
            )
                .into_response();
        }
        Err(err) => {
            return (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(serde_json::json!({ "error": format!("curl failed: {err}") })),
            )
                .into_response();
        }
    }

    let _ = Command::new("chmod")
        .args(["755", tmp_path.to_str().unwrap_or("/tmp/echoserverd.new")])
        .status()
        .await;

    let mv = Command::new("mv")
        .args([
            "-f",
            tmp_path.to_str().unwrap_or("/tmp/echoserverd.new"),
            exe_path.to_str().unwrap_or("/usr/local/bin/echoserverd"),
        ])
        .output()
        .await;

    match mv {
        Ok(out) if out.status.success() => {}
        Ok(out) => {
            let msg = String::from_utf8_lossy(&out.stderr);
            return (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(serde_json::json!({ "error": format!("Replace binary failed: {msg}") })),
            )
                .into_response();
        }
        Err(err) => {
            return (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(serde_json::json!({ "error": format!("Replace binary failed: {err}") })),
            )
                .into_response();
        }
    }

    tokio::spawn(async move {
        tokio::time::sleep(std::time::Duration::from_millis(600)).await;
        let _ = Command::new("systemctl")
            .args(["restart", "echoserverd.service"])
            .status()
            .await;
    });

    (StatusCode::OK, Json(serde_json::json!({ "ok": true }))).into_response()
}

pub async fn power_handler(
    State(state): State<AppState>,
    Json(body): Json<PowerRequest>,
) -> Response {
    let cmd_arg = match body.action.as_str() {
        "restart" => "reboot",
        "shutdown" => "poweroff",
        _ => {
            return (
                StatusCode::BAD_REQUEST,
                Json(serde_json::json!({ "error": "Invalid power action" })),
            )
                .into_response();
        }
    };

    if body.password.is_empty() {
        return (
            StatusCode::BAD_REQUEST,
            Json(serde_json::json!({ "error": "Password is required" })),
        )
            .into_response();
    }

    let admin = match state.db.get_admin_user() {
        Ok(Some(a)) => a,
        Ok(None) => {
            return (
                StatusCode::BAD_REQUEST,
                Json(serde_json::json!({ "error": "No admin account configured" })),
            )
                .into_response();
        }
        Err(e) => {
            return (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(serde_json::json!({ "error": e })),
            )
                .into_response();
        }
    };

    let pw = body.password.clone();
    let hash = admin.1;
    let valid = tokio::task::spawn_blocking(move || crate::auth::verify_password(&pw, &hash))
        .await
        .unwrap_or(false);
    if !valid {
        return (
            StatusCode::UNAUTHORIZED,
            Json(serde_json::json!({ "error": "Incorrect password" })),
        )
            .into_response();
    }

    tokio::spawn(async move {
        tokio::time::sleep(std::time::Duration::from_millis(500)).await;
        let _ = Command::new("systemctl").arg(cmd_arg).status().await;
    });

    (StatusCode::OK, Json(serde_json::json!({ "ok": true }))).into_response()
}
