use std::path::PathBuf;

use axum::{
    Json,
    http::StatusCode,
    response::{IntoResponse, Response},
};

use crate::AppState;

pub(super) fn canonical_data_dir(state: &AppState) -> PathBuf {
    let data = &state.config.data_dir;
    let _ = std::fs::create_dir_all(data.join("Stacks"));
    let _ = std::fs::create_dir_all(data.join("Downloads"));
    let _ = std::fs::create_dir_all(data.join("Media"));
    std::fs::canonicalize(data).unwrap_or_else(|_| data.clone())
}

pub(super) fn err(status: StatusCode, msg: impl Into<String>) -> Response {
    (status, Json(serde_json::json!({ "error": msg.into() }))).into_response()
}

pub(super) fn validate_entry_name(raw: &str) -> Option<&str> {
    let name = raw.trim();
    if name.is_empty() || name.contains('/') || name.contains('\\') || name == ".." {
        None
    } else {
        Some(name)
    }
}
