use std::time::Duration;

use tokio::process::Command;

use crate::AppState;

pub fn spawn_usb_automount(state: AppState) {
    tokio::spawn(async move {
        let mut ticker = tokio::time::interval(Duration::from_secs(5));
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

            let Ok(entries) = std::fs::read_dir("/sys/block") else {
                continue;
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
                        let target = state.config.data_dir.join("Media").join(&pname);
                        if tokio::fs::create_dir_all(&target).await.is_ok() {
                            let _ = Command::new("mount")
                                .arg(&dev_node)
                                .arg(&target)
                                .status()
                                .await;
                        }
                    }
                }
            }
        }
    });
}
