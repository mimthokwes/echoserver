use std::path::{Path, PathBuf};

use axum::{
    Json,
    extract::{Multipart, Query, State},
    http::{StatusCode, header},
    response::{IntoResponse, Response},
};
use serde::{Deserialize, Serialize};
use sysinfo::Disks;
use tokio::process::Command;

use crate::AppState;

#[derive(Serialize)]
pub struct FileLocation {
    pub id: String,
    pub label: String,
    pub path: String,
    pub kind: &'static str, // "shortcut" | "external"
    pub size_label: Option<String>,
}

#[derive(Serialize)]
pub struct LocationsResponse {
    pub shortcuts: Vec<FileLocation>,
    pub externals: Vec<FileLocation>,
    pub used_bytes: u64,
    pub total_bytes: u64,
}

#[derive(Serialize)]
pub struct FileEntry {
    pub name: String,
    pub path: String,
    pub is_dir: bool,
    pub size: u64,
    pub item_count: Option<usize>,
    pub ext: String,
}

#[derive(Serialize)]
pub struct ListFilesResponse {
    pub path: String,
    pub entries: Vec<FileEntry>,
}

#[derive(Deserialize)]
pub struct PathQuery {
    pub path: Option<String>,
}

#[derive(Deserialize)]
pub struct CreateFolderRequest {
    pub parent: String,
    pub name: String,
}

#[derive(Deserialize)]
pub struct RenameRequest {
    pub path: String,
    pub new_name: String,
}

#[derive(Deserialize)]
pub struct CopyRequest {
    pub path: String,
    pub dest_dir: Option<String>,
}

#[derive(Deserialize)]
pub struct DeleteRequest {
    pub paths: Vec<String>,
}

#[derive(Deserialize)]
pub struct EjectRequest {
    pub mount_point: String,
}

#[derive(Deserialize)]
pub struct SaveContentRequest {
    pub path: String,
    pub content: String,
}

fn canonical_data_dir(state: &AppState) -> PathBuf {
    let data = &state.config.data_dir;
    let _ = std::fs::create_dir_all(data.join("Stacks"));
    let _ = std::fs::create_dir_all(data.join("Downloads"));
    let _ = std::fs::create_dir_all(data.join("Media"));
    std::fs::canonicalize(data).unwrap_or_else(|_| data.clone())
}

fn err(status: StatusCode, msg: impl Into<String>) -> Response {
    (status, Json(serde_json::json!({ "error": msg.into() }))).into_response()
}

pub async fn locations_handler(State(state): State<AppState>) -> impl IntoResponse {
    let data = canonical_data_dir(&state);
    let data_str = data.to_string_lossy().to_string();

    let shortcuts = vec![
        FileLocation {
            id: "root".into(),
            label: "Root (/)".into(),
            path: "/".into(),
            kind: "shortcut",
            size_label: None,
        },
        FileLocation {
            id: "data".into(),
            label: "DATA".into(),
            path: data_str.clone(),
            kind: "shortcut",
            size_label: None,
        },
        FileLocation {
            id: "stacks".into(),
            label: "Stacks".into(),
            path: data.join("Stacks").to_string_lossy().to_string(),
            kind: "shortcut",
            size_label: None,
        },
        FileLocation {
            id: "downloads".into(),
            label: "Downloads".into(),
            path: data.join("Downloads").to_string_lossy().to_string(),
            kind: "shortcut",
            size_label: None,
        },
        FileLocation {
            id: "media".into(),
            label: "Media".into(),
            path: data.join("Media").to_string_lossy().to_string(),
            kind: "shortcut",
            size_label: None,
        },
    ];

    let disks = Disks::new_with_refreshed_list();
    let mut externals = Vec::new();
    let mut used_bytes = 0u64;
    let mut total_bytes = 1u64;

    for d in &disks {
        let mp = d.mount_point().to_string_lossy().to_string();
        if mp == "/" {
            total_bytes = d.total_space().max(1);
            used_bytes = total_bytes.saturating_sub(d.available_space());
        } else if d.is_removable()
            || mp.starts_with("/media/")
            || mp.starts_with("/mnt/")
            || mp.starts_with("/run/media/")
        {
            let name = d
                .mount_point()
                .file_name()
                .and_then(|n| n.to_str())
                .unwrap_or("USB")
                .to_string();
            let gb = d.total_space() as f64 / (1024.0 * 1024.0 * 1024.0);
            externals.push(FileLocation {
                id: mp.clone(),
                label: format!("{name} ({gb:.0}G)"),
                path: mp,
                kind: "external",
                size_label: Some(format!("{gb:.0}G")),
            });
        }
    }

    Json(LocationsResponse {
        shortcuts,
        externals,
        used_bytes,
        total_bytes,
    })
}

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

pub async fn create_folder_handler(Json(body): Json<CreateFolderRequest>) -> Response {
    let name = body.name.trim();
    if name.is_empty() || name.contains('/') || name.contains('\\') || name == ".." {
        return err(StatusCode::BAD_REQUEST, "Invalid folder name");
    }
    let target = Path::new(&body.parent).join(name);
    match std::fs::create_dir_all(&target) {
        Ok(_) => (StatusCode::CREATED, Json(serde_json::json!({ "ok": true }))).into_response(),
        Err(e) => err(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()),
    }
}

pub async fn create_file_handler(Json(body): Json<CreateFolderRequest>) -> Response {
    let name = body.name.trim();
    if name.is_empty() || name.contains('/') || name.contains('\\') || name == ".." {
        return err(StatusCode::BAD_REQUEST, "Invalid file name");
    }
    let target = Path::new(&body.parent).join(name);
    if target.exists() {
        return err(StatusCode::CONFLICT, "File already exists");
    }
    match std::fs::write(&target, b"") {
        Ok(_) => (
            StatusCode::CREATED,
            Json(serde_json::json!({
                "ok": true,
                "path": target.to_string_lossy().to_string(),
                "name": name,
            })),
        )
            .into_response(),
        Err(e) => err(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()),
    }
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

pub async fn rename_handler(Json(body): Json<RenameRequest>) -> Response {
    let new_name = body.new_name.trim();
    if new_name.is_empty() || new_name.contains('/') || new_name.contains('\\') || new_name == ".."
    {
        return err(StatusCode::BAD_REQUEST, "Invalid name");
    }
    let src = PathBuf::from(&body.path);
    let Some(parent) = src.parent() else {
        return err(StatusCode::BAD_REQUEST, "Invalid path");
    };
    let dst = parent.join(new_name);
    match std::fs::rename(&src, &dst) {
        Ok(_) => Json(serde_json::json!({ "ok": true })).into_response(),
        Err(e) => err(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()),
    }
}

fn copy_recursive(src: &Path, dst: &Path) -> std::io::Result<()> {
    if src.is_dir() {
        std::fs::create_dir_all(dst)?;
        for entry in std::fs::read_dir(src)? {
            let entry = entry?;
            copy_recursive(&entry.path(), &dst.join(entry.file_name()))?;
        }
        Ok(())
    } else {
        std::fs::copy(src, dst).map(|_| ())
    }
}

pub async fn copy_handler(Json(body): Json<CopyRequest>) -> Response {
    let src = PathBuf::from(&body.path);
    let Some(file_name) = src.file_name().and_then(|n| n.to_str()) else {
        return err(StatusCode::BAD_REQUEST, "Invalid source path");
    };
    let dest_dir = body
        .dest_dir
        .map(PathBuf::from)
        .or_else(|| src.parent().map(Path::to_path_buf));
    let Some(dest_dir) = dest_dir else {
        return err(StatusCode::BAD_REQUEST, "Invalid destination");
    };

    let mut candidate = dest_dir.join(file_name);
    if candidate == src || candidate.exists() {
        candidate = dest_dir.join(format!("{file_name}_copy"));
    }

    match copy_recursive(&src, &candidate) {
        Ok(_) => Json(serde_json::json!({ "ok": true })).into_response(),
        Err(e) => err(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()),
    }
}

pub async fn delete_handler(Json(body): Json<DeleteRequest>) -> Response {
    for p in body.paths {
        let path = PathBuf::from(&p);
        if path == Path::new("/") {
            return err(StatusCode::BAD_REQUEST, "Cannot delete root");
        }
        let res = if path.is_dir() {
            std::fs::remove_dir_all(&path)
        } else {
            std::fs::remove_file(&path)
        };
        if let Err(e) = res {
            return err(StatusCode::INTERNAL_SERVER_ERROR, e.to_string());
        }
    }
    Json(serde_json::json!({ "ok": true })).into_response()
}

pub async fn eject_handler(Json(body): Json<EjectRequest>) -> Response {
    let out = Command::new("umount")
        .arg(&body.mount_point)
        .output()
        .await;
    match out {
        Ok(o) if o.status.success() => Json(serde_json::json!({ "ok": true })).into_response(),
        Ok(o) => err(
            StatusCode::INTERNAL_SERVER_ERROR,
            String::from_utf8_lossy(&o.stderr).trim().to_string(),
        ),
        Err(e) => err(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()),
    }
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
