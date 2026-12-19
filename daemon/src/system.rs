use std::{
    sync::{Arc, Mutex},
    time::{Duration, Instant},
};

use axum::{
    Json,
    extract::{
        State,
        ws::{Message, WebSocket, WebSocketUpgrade},
    },
    response::IntoResponse,
};
use serde::Serialize;
use sysinfo::{Components, Disks, Networks, System};
use tokio::process::Command;

use crate::{AppState, auth::get_host_identity};

#[derive(Debug, Clone, Serialize)]
pub struct StorageSummary {
    pub label: String,
    pub used_bytes: u64,
    pub total_bytes: u64,
    pub percent: f32,
    pub healthy: bool,
}

#[derive(Debug, Clone, Serialize)]
pub struct SystemStatus {
    pub cpu_percent: f32,
    pub temp_celsius: Option<f32>,
    pub ram_used_bytes: u64,
    pub ram_total_bytes: u64,
    pub ram_percent: f32,
    pub net_rx_bytes_sec: u64,
    pub net_tx_bytes_sec: u64,
    pub uptime_seconds: u64,
    pub load_avg_1m: f64,
    pub storage: StorageSummary,
}

pub struct SystemMonitor {
    sys: System,
    networks: Networks,
    disks: Disks,
    components: Components,
    last_sample: Instant,
}

impl SystemMonitor {
    pub fn new() -> Arc<Mutex<Self>> {
        let mut sys = System::new_all();
        sys.refresh_cpu_usage();
        sys.refresh_memory();
        let networks = Networks::new_with_refreshed_list();
        let disks = Disks::new_with_refreshed_list();
        let components = Components::new_with_refreshed_list();

        Arc::new(Mutex::new(Self {
            sys,
            networks,
            disks,
            components,
            last_sample: Instant::now(),
        }))
    }

    pub fn sample(&mut self) -> SystemStatus {
        self.sys.refresh_cpu_usage();
        self.sys.refresh_memory();
        self.networks.refresh(false);
        self.disks.refresh(false);
        self.components.refresh(false);

        let now = Instant::now();
        let elapsed = now.duration_since(self.last_sample).as_secs_f64().max(0.5);
        self.last_sample = now;

        let cpu_percent = self.sys.global_cpu_usage();
        let ram_used = self.sys.used_memory();
        let ram_total = self.sys.total_memory().max(1);
        let ram_percent = (ram_used as f32 / ram_total as f32) * 100.0;

        let mut rx_total: u64 = 0;
        let mut tx_total: u64 = 0;
        for (iface, data) in &self.networks {
            if iface == "lo" {
                continue;
            }
            rx_total = rx_total.saturating_add(data.received());
            tx_total = tx_total.saturating_add(data.transmitted());
        }

        let temp_celsius = read_soc_temp().or_else(|| {
            self.components
                .iter()
                .filter_map(|c| c.temperature())
                .next()
        });

        let root_disk = self
            .disks
            .iter()
            .find(|d| d.mount_point() == std::path::Path::new("/"))
            .or_else(|| self.disks.first());

        let storage = if let Some(d) = root_disk {
            let total = d.total_space().max(1);
            let avail = d.available_space();
            let used = total.saturating_sub(avail);
            let percent = (used as f32 / total as f32) * 100.0;
            StorageSummary {
                label: "Root Storage".to_string(),
                used_bytes: used,
                total_bytes: total,
                percent,
                healthy: percent < 90.0,
            }
        } else {
            StorageSummary {
                label: "Root Storage".to_string(),
                used_bytes: 0,
                total_bytes: 1,
                percent: 0.0,
                healthy: true,
            }
        };

        let load = System::load_average();

        SystemStatus {
            cpu_percent,
            temp_celsius,
            ram_used_bytes: ram_used,
            ram_total_bytes: ram_total,
            ram_percent,
            net_rx_bytes_sec: (rx_total as f64 / elapsed) as u64,
            net_tx_bytes_sec: (tx_total as f64 / elapsed) as u64,
            uptime_seconds: System::uptime(),
            load_avg_1m: load.one,
            storage,
        }
    }
}

fn read_soc_temp() -> Option<f32> {
    let raw = std::fs::read_to_string("/sys/class/thermal/thermal_zone0/temp").ok()?;
    let milli: f32 = raw.trim().parse().ok()?;
    Some(milli / 1000.0)
}

pub async fn status_handler(State(state): State<AppState>) -> impl IntoResponse {
    let status = {
        let mut mon = state.monitor.lock().expect("monitor lock poisoned");
        mon.sample()
    };
    Json(status)
}

pub async fn ws_handler(
    ws: WebSocketUpgrade,
    State(state): State<AppState>,
) -> impl IntoResponse {
    ws.on_upgrade(move |socket| handle_ws(socket, state))
}

async fn handle_ws(mut socket: WebSocket, state: AppState) {
    let mut ticker = tokio::time::interval(Duration::from_secs(2));
    loop {
        tokio::select! {
            _ = ticker.tick() => {
                let status = {
                    let mut mon = state.monitor.lock().expect("monitor lock poisoned");
                    mon.sample()
                };
                let Ok(payload) = serde_json::to_string(&status) else {
                    break;
                };
                if socket.send(Message::Text(payload.into())).await.is_err() {
                    break;
                }
            }
            msg = socket.recv() => {
                if matches!(msg, None | Some(Ok(Message::Close(_))) | Some(Err(_))) {
                    break;
                }
            }
        }
    }
}

#[derive(Serialize)]
pub struct SystemInfoResponse {
    pub hostname: String,
    pub ip: String,
    pub arch: &'static str,
    pub os_name: String,
    pub kernel_version: String,
}

pub async fn info_handler() -> impl IntoResponse {
    let (hostname, ip) = get_host_identity();
    Json(SystemInfoResponse {
        hostname,
        ip,
        arch: std::env::consts::ARCH,
        os_name: System::long_os_version().unwrap_or_else(|| "Linux".to_string()),
        kernel_version: System::kernel_version().unwrap_or_else(|| "unknown".to_string()),
    })
}

pub async fn storage_handler(State(state): State<AppState>) -> impl IntoResponse {
    let mut list = Vec::new();
    let mon = state.monitor.lock().expect("monitor lock poisoned");
    for d in &mon.disks {
        let total = d.total_space().max(1);
        let used = total.saturating_sub(d.available_space());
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
