use std::{
    sync::{Arc, Mutex},
    time::{Duration, Instant},
};

use sysinfo::{Components, Disks, Networks, System};

use super::{
    models::{StorageSummary, SystemStatus},
    storage::disk_usage_bytes,
};

const SNAPSHOT_TTL: Duration = Duration::from_millis(1500);

pub struct SystemMonitor {
    sys: System,
    networks: Networks,
    pub(super) disks: Disks,
    components: Components,
    last_sample: Instant,
    cached: Option<(Instant, SystemStatus, Arc<str>)>,
}

impl SystemMonitor {
    pub fn new() -> Arc<Mutex<Self>> {
        let mut sys = System::new();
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
            cached: None,
        }))
    }

    pub fn disks_snapshot(&mut self) -> Vec<(std::path::PathBuf, String, String, u64, u64, bool)> {
        self.disks.refresh(false);
        self.disks
            .iter()
            .map(|d| {
                (
                    d.mount_point().to_path_buf(),
                    d.name().to_string_lossy().to_string(),
                    d.file_system().to_string_lossy().to_string(),
                    d.total_space(),
                    d.available_space(),
                    d.is_removable(),
                )
            })
            .collect()
    }

    pub fn sample_cached(&mut self) -> SystemStatus {
        if let Some((at, ref status, _)) = self.cached
            && at.elapsed() < SNAPSHOT_TTL
        {
            return status.clone();
        }
        self.sample()
    }

    pub fn sample_json(&mut self) -> Arc<str> {
        let status = self.sample();
        if let Some((_, _, ref json)) = self.cached {
            return json.clone();
        }
        let s: Arc<str> = serde_json::to_string(&status)
            .unwrap_or_else(|_| "{}".to_string())
            .into();
        s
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
            let (used, total) = disk_usage_bytes(
                d.mount_point(),
                d.total_space(),
                d.available_space(),
            );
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

        let status = SystemStatus {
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
        };
        let json: Arc<str> = serde_json::to_string(&status)
            .unwrap_or_else(|_| "{}".to_string())
            .into();
        self.cached = Some((now, status.clone(), json));
        status
    }
}

fn read_soc_temp() -> Option<f32> {
    let raw = std::fs::read_to_string("/sys/class/thermal/thermal_zone0/temp").ok()?;
    let milli: f32 = raw.trim().parse().ok()?;
    Some(milli / 1000.0)
}
