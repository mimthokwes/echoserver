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
    pub wallpaper_opacity: u8,
    pub automount_usb: bool,
    pub version: &'static str,
}

#[derive(Deserialize)]
pub struct UpdateSettingsRequest {
    pub show_search_bar: Option<bool>,
    pub webui_port: Option<u16>,
    pub wallpaper_opacity: Option<u8>,
    pub automount_usb: Option<bool>,
}

#[derive(Deserialize)]
pub struct PowerRequest {
    pub action: String,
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
    let wallpaper_opacity = state
        .db
        .get_setting("wallpaper_opacity")
        .and_then(|v| v.parse::<u8>().ok())
        .unwrap_or(72);
    let automount_usb = state
        .db
        .get_setting("automount_usb")
        .map(|v| v != "false")
        .unwrap_or(true);

    SettingsResponse {
        show_search_bar,
        webui_port,
        has_wallpaper,
        wallpaper_opacity,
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
    Json(read_settings(&state))
}

pub async fn serve_wallpaper_handler(State(state): State<AppState>) -> Response {
    let target = state.config.resolved_state_dir().join("wallpaper.bin");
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
            (header::CACHE_CONTROL, "no-store".to_string()),
        ],
        bytes,
    )
        .into_response()
}

pub async fn check_update_handler() -> impl IntoResponse {
    let current = env!("CARGO_PKG_VERSION");
    Json(serde_json::json!({
        "current_version": current,
        "latest_version": current,
        "up_to_date": true
    }))
}

pub async fn power_handler(Json(body): Json<PowerRequest>) -> Response {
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

    tokio::spawn(async move {
        tokio::time::sleep(std::time::Duration::from_millis(500)).await;
        let _ = Command::new("systemctl").arg(cmd_arg).status().await;
    });

    (StatusCode::OK, Json(serde_json::json!({ "ok": true }))).into_response()
}
