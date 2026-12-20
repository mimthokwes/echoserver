use std::path::{Path, PathBuf};

use axum::{
    Json,
    http::StatusCode,
    response::{IntoResponse, Response},
};

use super::{
    models::{CopyRequest, CreateFolderRequest, DeleteRequest, RenameRequest},
    path::{err, validate_entry_name},
};

pub async fn create_folder_handler(Json(body): Json<CreateFolderRequest>) -> Response {
    let Some(name) = validate_entry_name(&body.name) else {
        return err(StatusCode::BAD_REQUEST, "Invalid folder name");
    };
    let target = Path::new(&body.parent).join(name);
    match std::fs::create_dir_all(&target) {
        Ok(_) => (StatusCode::CREATED, Json(serde_json::json!({ "ok": true }))).into_response(),
        Err(e) => err(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()),
    }
}

pub async fn create_file_handler(Json(body): Json<CreateFolderRequest>) -> Response {
    let Some(name) = validate_entry_name(&body.name) else {
        return err(StatusCode::BAD_REQUEST, "Invalid file name");
    };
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

pub async fn rename_handler(Json(body): Json<RenameRequest>) -> Response {
    let Some(new_name) = validate_entry_name(&body.new_name) else {
        return err(StatusCode::BAD_REQUEST, "Invalid name");
    };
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
