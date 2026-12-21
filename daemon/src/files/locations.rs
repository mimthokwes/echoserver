use std::{
    collections::{HashMap, HashSet},
    path::{Path, PathBuf},
};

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

fn decode_udev_label(raw: &str) -> String {
    let mut out = String::with_capacity(raw.len());
    let bytes = raw.as_bytes();
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i] == b'\\'
            && i + 3 < bytes.len()
            && bytes[i + 1] == b'x'
            && let Ok(hex) = std::str::from_utf8(&bytes[i + 2..i + 4])
            && let Ok(val) = u8::from_str_radix(hex, 16)
        {
            out.push(val as char);
            i += 4;
            continue;
        }
        out.push(bytes[i] as char);
        i += 1;
    }
    out
}

fn device_label_map() -> HashMap<PathBuf, String> {
    let mut map = HashMap::new();
    let Ok(entries) = std::fs::read_dir("/dev/disk/by-label") else {
        return map;
    };
    for entry in entries.flatten() {
        let Ok(target) = std::fs::canonicalize(entry.path()) else {
            continue;
        };
        if let Some(raw_name) = entry.file_name().to_str() {
            let label = decode_udev_label(raw_name);
            if !label.is_empty() {
                map.entry(target).or_insert(label);
            }
        }
    }
    map
}

fn is_excluded_mount(mp: &str, dev_name: &str, fs_type: &str) -> bool {
    if !dev_name.starts_with("/dev/") || dev_name.starts_with("/dev/loop") {
        return true;
    }
    const EXCLUDED_PREFIXES: &[&str] = &[
        "/var/lib/docker",
        "/run/docker",
        "/var/lib/containerd",
        "/run/containerd",
        "/snap/",
        "/boot",
        "/sys/",
        "/proc/",
    ];
    if EXCLUDED_PREFIXES.iter().any(|p| mp.starts_with(p)) {
        return true;
    }
    matches!(
        fs_type.to_ascii_lowercase().as_str(),
        "overlay" | "tmpfs" | "devtmpfs" | "squashfs" | "proc" | "sysfs" | "nsfs"
    )
}

fn resolve_disk_label(
    dev_name: &str,
    mount_point: &Path,
    labels: &HashMap<PathBuf, String>,
) -> String {
    if let Ok(canon) = std::fs::canonicalize(dev_name)
        && let Some(label) = labels.get(&canon)
    {
        return label.clone();
    }
    mount_point
        .file_name()
        .and_then(|n| n.to_str())
        .unwrap_or("USB")
        .to_string()
}

pub async fn locations_handler(State(state): State<AppState>) -> impl IntoResponse {
    let data = canonical_data_dir(&state);
    let data_str = data.to_string_lossy().to_string();

    let mut shortcuts = vec![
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
    ];
    shortcuts.extend(data_dir_shortcuts(&data));

    let disks = Disks::new_with_refreshed_list();
    let labels = device_label_map();
    let media_dir = data.join("Media");
    let mut seen_mounts = HashSet::new();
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
            continue;
        }

        let dev_name = d.name().to_string_lossy();
        let fs_type = d.file_system().to_string_lossy();
        if is_excluded_mount(&mp, &dev_name, &fs_type) {
            continue;
        }

        let is_external_mount = d.is_removable()
            || mp.starts_with("/media/")
            || mp.starts_with("/mnt/")
            || mp.starts_with("/run/media/")
            || d.mount_point().starts_with(&media_dir);

        if is_external_mount && seen_mounts.insert(mp.clone()) {
            let name = resolve_disk_label(&dev_name, d.mount_point(), &labels);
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

fn data_dir_shortcuts(data: &Path) -> Vec<FileLocation> {
    let mut dirs: Vec<(String, PathBuf)> = std::fs::read_dir(data)
        .ok()
        .into_iter()
        .flatten()
        .flatten()
        .filter_map(|entry| {
            let file_type = entry.file_type().ok()?;
            if !file_type.is_dir() {
                return None;
            }
            let name = entry.file_name().to_string_lossy().to_string();
            if name.starts_with('.') {
                return None;
            }
            Some((name, entry.path()))
        })
        .collect();

    dirs.sort_by(|(a, _), (b, _)| a.to_lowercase().cmp(&b.to_lowercase()));

    dirs.into_iter()
        .map(|(name, path)| FileLocation {
            id: name.to_lowercase(),
            label: name,
            path: path.to_string_lossy().to_string(),
            kind: "shortcut",
            size_label: None,
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::data_dir_shortcuts;

    #[test]
    fn lists_visible_subdirs_sorted_excluding_hidden_and_files() {
        let base = std::env::temp_dir().join(format!(
            "echoserver-locations-test-{}",
            std::process::id()
        ));
        std::fs::create_dir_all(base.join(".echoserver")).unwrap();
        std::fs::create_dir_all(base.join("Stacks")).unwrap();
        std::fs::create_dir_all(base.join("AppData")).unwrap();
        std::fs::create_dir_all(base.join("Gallery")).unwrap();
        std::fs::write(base.join("readme.txt"), b"hi").unwrap();

        let shortcuts = data_dir_shortcuts(&base);
        let labels: Vec<&str> = shortcuts.iter().map(|s| s.label.as_str()).collect();
        let ids: Vec<&str> = shortcuts.iter().map(|s| s.id.as_str()).collect();

        assert_eq!(labels, vec!["AppData", "Gallery", "Stacks"]);
        assert_eq!(ids, vec!["appdata", "gallery", "stacks"]);

        let _ = std::fs::remove_dir_all(&base);
    }
}
