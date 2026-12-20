use std::path::{Path, PathBuf};

use axum::{
    Json,
    extract::{Multipart, Query},
    http::{StatusCode, header},
    response::{IntoResponse, Response},
};

use super::{models::PathQuery, path::err};

pub async fn upload_handler(
    Query(query): Query<PathQuery>,
    mut multipart: Multipart,
) -> Response {
    let Some(dir) = query.path.filter(|p| !p.trim().is_empty()) else {
        return err(StatusCode::BAD_REQUEST, "Missing destination path");
    };
    let dest_dir = PathBuf::from(dir);
    if !dest_dir.is_dir() {
        return err(StatusCode::BAD_REQUEST, "Destination is not a directory");
    }

    let mut uploaded = 0usize;
    while let Ok(Some(field)) = multipart.next_field().await {
        let Some(filename) = field.file_name().map(str::to_string) else {
            continue;
        };
        let mut rel = PathBuf::new();
        for comp in Path::new(&filename).components() {
            if let std::path::Component::Normal(s) = comp {
                rel.push(s);
            }
        }
        if rel.as_os_str().is_empty() {
            rel.push("upload.bin");
        }
        let target_path = dest_dir.join(&rel);
        if let Some(parent) = target_path.parent() {
            let _ = tokio::fs::create_dir_all(parent).await;
        }
        let Ok(bytes) = field.bytes().await else {
            return err(StatusCode::BAD_REQUEST, "Failed to read upload stream");
        };
        if let Err(e) = tokio::fs::write(&target_path, &bytes).await {
            return err(StatusCode::INTERNAL_SERVER_ERROR, e.to_string());
        }
        uploaded += 1;
    }

    Json(serde_json::json!({ "ok": true, "uploaded": uploaded })).into_response()
}

pub async fn download_handler(Query(query): Query<PathQuery>) -> Response {
    let Some(path) = query.path else {
        return err(StatusCode::BAD_REQUEST, "Missing path");
    };
    let file_path = PathBuf::from(&path);
    if !file_path.is_file() {
        return err(StatusCode::NOT_FOUND, "File not found");
    }
    let Ok(bytes) = tokio::fs::read(&file_path).await else {
        return err(StatusCode::INTERNAL_SERVER_ERROR, "Failed to read file");
    };
    let name = file_path
        .file_name()
        .and_then(|n| n.to_str())
        .unwrap_or("download");
    let mime = mime_guess::from_path(&file_path)
        .first_or_octet_stream()
        .to_string();

    (
        StatusCode::OK,
        [
            (header::CONTENT_TYPE, mime),
            (
                header::CONTENT_DISPOSITION,
                format!("attachment; filename=\"{name}\""),
            ),
        ],
        bytes,
    )
        .into_response()
}

pub async fn preview_handler(Query(query): Query<PathQuery>) -> Response {
    let Some(path) = query.path else {
        return err(StatusCode::BAD_REQUEST, "Missing path");
    };
    let file_path = PathBuf::from(&path);
    if !file_path.is_file() {
        return err(StatusCode::NOT_FOUND, "File not found");
    }
    let mime = mime_guess::from_path(&file_path)
        .first_or_octet_stream()
        .to_string();
    if !mime.starts_with("image/") {
        return err(StatusCode::BAD_REQUEST, "Preview only supports image files");
    }
    let Ok(bytes) = tokio::fs::read(&file_path).await else {
        return err(StatusCode::INTERNAL_SERVER_ERROR, "Failed to read file");
    };

    (
        StatusCode::OK,
        [
            (header::CONTENT_TYPE, mime),
            (header::CACHE_CONTROL, "private, max-age=60".to_string()),
        ],
        bytes,
    )
        .into_response()
}
