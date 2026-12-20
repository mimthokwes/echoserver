use axum::{Json, extract::State, response::IntoResponse};

use crate::AppState;

pub async fn storage_handler(State(state): State<AppState>) -> impl IntoResponse {
    let mut list = Vec::new();
    let mon = state.monitor.lock().expect("monitor lock poisoned");
    for d in &mon.disks {
        let (used, total) = disk_usage_bytes(
            d.mount_point(),
            d.total_space(),
            d.available_space(),
        );
        let percent = (used as f32 / total as f32) * 100.0;
        list.push(serde_json::json!({
            "label": d.name().to_string_lossy(),
            "mount_point": d.mount_point().to_string_lossy(),
            "used_bytes": used,
            "total_bytes": total,
            "percent": percent,
            "healthy": percent < 90.0,
        }));
    }
    Json(list)
}

/// Computes `(used_bytes, total_bytes)` for a mount point matching `df`
/// (`f_blocks - f_bfree`), excluding root-reserved blocks from `used_bytes`.
#[cfg(unix)]
pub fn disk_usage_bytes(
    mount_point: &std::path::Path,
    total_fallback: u64,
    avail_fallback: u64,
) -> (u64, u64) {
    use std::ffi::CString;
    use std::os::unix::ffi::OsStrExt;

    if let Ok(c_path) = CString::new(mount_point.as_os_str().as_bytes()) {
        let mut stat: libc::statvfs = unsafe { std::mem::zeroed() };
        if unsafe { libc::statvfs(c_path.as_ptr(), &mut stat) } == 0 {
            let bsize = if stat.f_frsize > 0 {
                stat.f_frsize as u64
            } else {
                stat.f_bsize as u64
            };
            let total = (stat.f_blocks as u64).saturating_mul(bsize).max(1);
            let used_blocks = (stat.f_blocks as u64).saturating_sub(stat.f_bfree as u64);
            let used = used_blocks.saturating_mul(bsize);
            return (used, total);
        }
    }
    let total = total_fallback.max(1);
    (total.saturating_sub(avail_fallback), total)
}

#[cfg(not(unix))]
pub fn disk_usage_bytes(
    _mount_point: &std::path::Path,
    total_fallback: u64,
    avail_fallback: u64,
) -> (u64, u64) {
    let total = total_fallback.max(1);
    (total.saturating_sub(avail_fallback), total)
}
