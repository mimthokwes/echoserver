use std::{
    collections::hash_map::DefaultHasher,
    hash::{Hash, Hasher},
    io::Cursor,
    path::{Path, PathBuf},
    sync::OnceLock,
    time::UNIX_EPOCH,
};

use axum::{
    Json,
    extract::{Multipart, Query, State},
    http::{StatusCode, header},
    response::{IntoResponse, Response},
};
use image::{ImageFormat, ImageReader};
use tokio::sync::Semaphore;

use crate::AppState;

use super::{models::PathQuery, path::err};

static THUMB_SEMAPHORE: OnceLock<Semaphore> = OnceLock::new();

fn thumb_semaphore() -> &'static Semaphore {
    THUMB_SEMAPHORE.get_or_init(|| Semaphore::new(3))
}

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

pub async fn preview_handler(
    State(state): State<AppState>,
    Query(query): Query<PathQuery>,
) -> Response {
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

    let is_thumb = matches!(query.thumb.as_deref(), Some("1" | "true"));
    let thumbs_dir = state.config.resolved_state_dir().join("thumbs");
    if is_thumb && mime != "image/svg+xml" && !is_inside_thumbs_dir(&thumbs_dir, &file_path) {
        return serve_thumbnail(&thumbs_dir, &file_path).await;
    }

    let Ok(bytes) = tokio::fs::read(&file_path).await else {
        return err(StatusCode::INTERNAL_SERVER_ERROR, "Failed to read file");
    };

    (
        StatusCode::OK,
        [
            (header::CONTENT_TYPE, mime),
            (header::CACHE_CONTROL, "private, max-age=300".to_string()),
        ],
        bytes,
    )
        .into_response()
}

async fn serve_thumbnail(thumbs_dir: &Path, file_path: &Path) -> Response {
    let cache_path = build_thumb_cache_path(thumbs_dir, file_path);

    if let Some(ref cp) = cache_path
        && let Ok(bytes) = tokio::fs::read(cp).await
    {
        return (
            StatusCode::OK,
            [
                (header::CONTENT_TYPE, "image/jpeg".to_string()),
                (header::CACHE_CONTROL, "private, max-age=3600".to_string()),
            ],
            bytes,
        )
            .into_response();
    }

    let Ok(_permit) = thumb_semaphore().acquire().await else {
        return err(StatusCode::INTERNAL_SERVER_ERROR, "Thumbnail worker closed");
    };

    // Re-check cache after acquiring semaphore in case another request just wrote it
    if let Some(ref cp) = cache_path
        && let Ok(bytes) = tokio::fs::read(cp).await
    {
        return (
            StatusCode::OK,
            [
                (header::CONTENT_TYPE, "image/jpeg".to_string()),
                (header::CACHE_CONTROL, "private, max-age=3600".to_string()),
            ],
            bytes,
        )
            .into_response();
    }

    let src = file_path.to_path_buf();
    let cp_clone = cache_path.clone();
    let thumbs_clone = thumbs_dir.to_path_buf();

    let res = tokio::task::spawn_blocking(move || -> Result<Vec<u8>, String> {
        let img = ImageReader::open(&src)
            .map_err(|e| e.to_string())?
            .with_guessed_format()
            .map_err(|e| e.to_string())?
            .decode()
            .map_err(|e| e.to_string())?;

        let thumb = img.thumbnail(160, 160);
        drop(img);

        let rgb = thumb.to_rgb8();
        let mut buf = Cursor::new(Vec::new());
        rgb.write_to(&mut buf, ImageFormat::Jpeg)
            .map_err(|e| e.to_string())?;
        let bytes = buf.into_inner();

        if let Some(cp) = cp_clone {
            let _ = std::fs::create_dir_all(&thumbs_clone);
            let _ = std::fs::write(&cp, &bytes);
            prune_thumb_cache(&thumbs_clone, 150, 100);
        }

        Ok(bytes)
    })
    .await;

    match res {
        Ok(Ok(bytes)) => (
            StatusCode::OK,
            [
                (header::CONTENT_TYPE, "image/jpeg".to_string()),
                (header::CACHE_CONTROL, "private, max-age=3600".to_string()),
            ],
            bytes,
        )
            .into_response(),
        _ => err(StatusCode::INTERNAL_SERVER_ERROR, "Failed to generate thumbnail"),
    }
}

fn build_thumb_cache_path(thumbs_dir: &Path, file_path: &Path) -> Option<PathBuf> {
    let meta = std::fs::metadata(file_path).ok()?;
    let mtime = meta
        .modified()
        .ok()
        .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
        .map(|d| d.as_secs())
        .unwrap_or(0);
    let mut hasher = DefaultHasher::new();
    file_path.hash(&mut hasher);
    meta.len().hash(&mut hasher);
    mtime.hash(&mut hasher);
    Some(thumbs_dir.join(format!("{:016x}.jpg", hasher.finish())))
}

fn prune_thumb_cache(thumbs_dir: &Path, high_water: usize, target: usize) {
    let Ok(rd) = std::fs::read_dir(thumbs_dir) else {
        return;
    };
    let mut items: Vec<(std::time::SystemTime, PathBuf)> = rd
        .flatten()
        .filter_map(|e| {
            let mtime = e.metadata().ok()?.modified().ok()?;
            Some((mtime, e.path()))
        })
        .collect();

    if items.len() <= high_water {
        return;
    }
    items.sort_by_key(|(t, _)| *t);
    let to_remove = items.len().saturating_sub(target);
    for (_, path) in items.into_iter().take(to_remove) {
        let _ = std::fs::remove_file(path);
    }
}

fn is_inside_thumbs_dir(thumbs_dir: &Path, file_path: &Path) -> bool {
    let thumbs_canon =
        std::fs::canonicalize(thumbs_dir).unwrap_or_else(|_| thumbs_dir.to_path_buf());
    let file_canon =
        std::fs::canonicalize(file_path).unwrap_or_else(|_| file_path.to_path_buf());
    file_canon.starts_with(&thumbs_canon)
}

#[cfg(test)]
mod tests {
    use super::is_inside_thumbs_dir;

    #[test]
    fn detects_files_inside_thumbs_dir() {
        let base = std::env::temp_dir().join(format!(
            "echoserver-thumbs-test-{}",
            std::process::id()
        ));
        let thumbs_dir = base.join(".echoserver").join("thumbs");
        let other_dir = base.join("photos");
        std::fs::create_dir_all(&thumbs_dir).unwrap();
        std::fs::create_dir_all(&other_dir).unwrap();

        let thumb_file = thumbs_dir.join("abc123.jpg");
        let photo_file = other_dir.join("pic.jpg");
        std::fs::write(&thumb_file, b"thumb").unwrap();
        std::fs::write(&photo_file, b"photo").unwrap();

        assert!(is_inside_thumbs_dir(&thumbs_dir, &thumb_file));
        assert!(!is_inside_thumbs_dir(&thumbs_dir, &photo_file));

        let _ = std::fs::remove_dir_all(&base);
    }
}
