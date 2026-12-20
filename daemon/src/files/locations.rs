use axum::{
    Json,
    extract::State,
    http::StatusCode,
    response::{IntoResponse, Response},
};
use sysinfo::Disks;
use tokio::process::Command;

use crate::AppState;

use super::{
    models::{EjectRequest, FileLocation, LocationsResponse},
    path::{canonical_data_dir, err},
};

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
            path: data_str,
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
            let (used, total) = crate::system::disk_usage_bytes(
                d.mount_point(),
                d.total_space(),
                d.available_space(),
            );
            total_bytes = total;
            used_bytes = used;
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
