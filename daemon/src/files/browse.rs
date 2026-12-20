use std::path::PathBuf;

use axum::{
    Json,
    extract::{Query, State},
    http::StatusCode,
    response::{IntoResponse, Response},
};

use crate::AppState;

use super::{
    models::{FileEntry, ListFilesResponse, PathQuery, SaveContentRequest},
    path::{canonical_data_dir, err},
};

pub async fn list_files_handler(
    State(state): State<AppState>,
    Query(query): Query<PathQuery>,
) -> Response {
    let default_dir = canonical_data_dir(&state);
    let target = query
        .path
        .filter(|p| !p.trim().is_empty())
        .map(PathBuf::from)
        .unwrap_or(default_dir);

    let Ok(read_dir) = std::fs::read_dir(&target) else {
        return err(StatusCode::NOT_FOUND, "Directory not found or unreadable");
    };

    let mut entries = Vec::new();
    for item in read_dir.flatten() {
        let path = item.path();
        let name = item.file_name().to_string_lossy().to_string();
        let Ok(meta) = item.metadata() else {
            continue;
        };
        let is_dir = meta.is_dir();
        let item_count = if is_dir {
            std::fs::read_dir(&path).ok().map(|rd| rd.count())
        } else {
            None
        };
        let ext = if is_dir {
            String::new()
        } else {
            path.extension()
                .and_then(|e| e.to_str())
                .unwrap_or("FILE")
                .to_uppercase()
        };

        entries.push(FileEntry {
            name,
            path: path.to_string_lossy().to_string(),
            is_dir,
            size: meta.len(),
            item_count,
            ext,
        });
    }

    entries.sort_by(|a, b| {
        b.is_dir
            .cmp(&a.is_dir)
            .then_with(|| a.name.to_lowercase().cmp(&b.name.to_lowercase()))
    });

    Json(ListFilesResponse {
        path: target.to_string_lossy().to_string(),
        entries,
    })
    .into_response()
}

pub async fn get_content_handler(Query(query): Query<PathQuery>) -> Response {
    let Some(path) = query.path else {
        return err(StatusCode::BAD_REQUEST, "Missing path");
    };
    let file_path = PathBuf::from(&path);
    if !file_path.is_file() {
        return err(StatusCode::NOT_FOUND, "File not found");
    }
    if let Ok(meta) = std::fs::metadata(&file_path)
        && meta.len() > 2 * 1024 * 1024
    {
        return err(
            StatusCode::PAYLOAD_TOO_LARGE,
            "File is larger than 2 MB limit for editor",
        );
    }
    let Ok(bytes) = tokio::fs::read(&file_path).await else {
        return err(StatusCode::INTERNAL_SERVER_ERROR, "Failed to read file");
    };
    let Ok(content) = String::from_utf8(bytes) else {
        return err(StatusCode::BAD_REQUEST, "Binary file cannot be opened in editor");
    };

    Json(serde_json::json!({
        "path": path,
        "content": content,
    }))
    .into_response()
}

pub async fn save_content_handler(Json(body): Json<SaveContentRequest>) -> Response {
    let file_path = PathBuf::from(&body.path);
    if let Err(e) = tokio::fs::write(&file_path, body.content.as_bytes()).await {
        return err(
            StatusCode::INTERNAL_SERVER_ERROR,
            format!("Failed to save file: {e}"),
        );
    }
    Json(serde_json::json!({ "ok": true })).into_response()
}
