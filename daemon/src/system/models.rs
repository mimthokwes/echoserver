use serde::Serialize;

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

#[derive(Serialize)]
pub struct SystemInfoResponse {
    pub hostname: String,
    pub ip: String,
    pub arch: &'static str,
    pub os_name: String,
    pub kernel_version: String,
}
