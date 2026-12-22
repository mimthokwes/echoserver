use std::{path::PathBuf, time::Duration};

use tokio::process::Command;

use crate::AppState;

fn scan_unmounted_usb_devices(media_dir: &PathBuf, mounts: &str) -> Vec<(String, PathBuf)> {
    let mut to_mount = Vec::new();
    let Ok(entries) = std::fs::read_dir("/sys/block") else {
        return to_mount;
    };

    for entry in entries.flatten() {
        let dev_name = entry.file_name().to_string_lossy().to_string();
        if !dev_name.starts_with("sd") {
            continue;
        }
        let removable_path = entry.path().join("removable");
        let is_removable = std::fs::read_to_string(removable_path)
            .map(|s| s.trim() == "1")
            .unwrap_or(false);
        if !is_removable {
            continue;
        }

        if let Ok(parts) = std::fs::read_dir(entry.path()) {
            for part in parts.flatten() {
                let pname = part.file_name().to_string_lossy().to_string();
                if !pname.starts_with(&dev_name) {
                    continue;
                }
                let dev_node = format!("/dev/{pname}");
                if mounts.contains(&dev_node) || !std::path::Path::new(&dev_node).exists() {
                    continue;
                }
                to_mount.push((dev_node, media_dir.join(&pname)));
            }
        }
    }

    to_mount
}

pub fn spawn_usb_automount(state: AppState) {
    tokio::spawn(async move {
        let mut ticker = tokio::time::interval(Duration::from_secs(5));
        let media_dir = state.canonical_data_dir.join("Media");
        loop {
            ticker.tick().await;
            let enabled = state
                .db
                .get_setting("automount_usb")
                .map(|v| v != "false")
                .unwrap_or(true);
            if !enabled {
                continue;
            }

            let Ok(mounts) = tokio::fs::read_to_string("/proc/mounts").await else {
                continue;
            };

            let media_clone = media_dir.clone();
            let Ok(to_mount) = tokio::task::spawn_blocking(move || {
                scan_unmounted_usb_devices(&media_clone, &mounts)
            })
            .await
            else {
                continue;
            };

            for (dev_node, target) in to_mount {
                if tokio::fs::create_dir_all(&target).await.is_ok() {
                    let _ = Command::new("mount")
                        .arg(&dev_node)
                        .arg(&target)
                        .status()
                        .await;
                }
            }
        }
    });
}
