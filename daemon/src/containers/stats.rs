use axum::{
    extract::ws::{Message, WebSocket, WebSocketUpgrade},
    response::IntoResponse,
};
use bollard::{
    Docker,
    container::{ListContainersOptions, StatsOptions},
};
use futures_util::{StreamExt, future::join_all};
use serde::Serialize;

#[derive(Serialize)]
pub struct ContainerStatRow {
    pub id: String,
    pub name: String,
    pub cpu_percent: f64,
    pub mem_usage: u64,
    pub mem_limit: u64,
    pub mem_percent: f64,
    pub net_rx: u64,
    pub net_tx: u64,
    pub block_read: u64,
    pub block_write: u64,
    pub pids: u64,
}

pub async fn docker_stats_ws_handler(ws: WebSocketUpgrade) -> impl IntoResponse {
    ws.on_upgrade(handle_docker_stats_ws)
}

async fn handle_docker_stats_ws(mut socket: WebSocket) {
    let Ok(docker) = Docker::connect_with_local_defaults() else {
        let _ = socket.send(Message::Text("[]".into())).await;
        return;
    };

    let mut ticker = tokio::time::interval(std::time::Duration::from_secs(2));
    loop {
        tokio::select! {
            _ = ticker.tick() => {
                let containers = docker
                    .list_containers(Some(ListContainersOptions::<String> {
                        all: false,
                        ..Default::default()
                    }))
                    .await
                    .unwrap_or_default();

                let futs = containers.into_iter().filter_map(|c| {
                    let cid = c.id?;
                    let name = c
                        .names
                        .and_then(|n| n.into_iter().next())
                        .map(|s| s.trim_start_matches('/').to_string())
                        .unwrap_or_else(|| cid.chars().take(12).collect());
                    let client = docker.clone();
                    Some(async move {
                        let mut stream = client.stats(
                            &cid,
                            Some(StatsOptions {
                                stream: false,
                                one_shot: true,
                            }),
                        );
                        let stat = stream.next().await?.ok()?;

                        let cpu_delta = stat
                            .cpu_stats
                            .cpu_usage
                            .total_usage
                            .saturating_sub(stat.precpu_stats.cpu_usage.total_usage)
                            as f64;
                        let sys_delta = stat
                            .cpu_stats
                            .system_cpu_usage
                            .unwrap_or(0)
                            .saturating_sub(stat.precpu_stats.system_cpu_usage.unwrap_or(0))
                            as f64;
                        let cpus = stat.cpu_stats.online_cpus.unwrap_or(1).max(1) as f64;
                        let cpu_percent = if sys_delta > 0.0 && cpu_delta > 0.0 {
                            (cpu_delta / sys_delta) * cpus * 100.0
                        } else {
                            0.0
                        };

                        let mem_usage = stat.memory_stats.usage.unwrap_or(0);
                        let mem_limit = stat.memory_stats.limit.unwrap_or(1).max(1);
                        let mem_percent = (mem_usage as f64 / mem_limit as f64) * 100.0;

                        let (mut net_rx, mut net_tx) = (0u64, 0u64);
                        if let Some(nets) = stat.networks {
                            for (_, n) in nets {
                                net_rx = net_rx.saturating_add(n.rx_bytes);
                                net_tx = net_tx.saturating_add(n.tx_bytes);
                            }
                        }

                        let (mut block_read, mut block_write) = (0u64, 0u64);
                        if let Some(io) = stat.blkio_stats.io_service_bytes_recursive {
                            for entry in io {
                                match entry.op.as_str() {
                                    "read" | "Read" => block_read = block_read.saturating_add(entry.value),
                                    "write" | "Write" => block_write = block_write.saturating_add(entry.value),
                                    _ => {}
                                }
                            }
                        }

                        let pids = stat.pids_stats.current.unwrap_or(0);

                        Some(ContainerStatRow {
                            id: cid.chars().take(12).collect(),
                            name,
                            cpu_percent,
                            mem_usage,
                            mem_limit,
                            mem_percent,
                            net_rx,
                            net_tx,
                            block_read,
                            block_write,
                            pids,
                        })
                    })
                });

                let rows: Vec<ContainerStatRow> = join_all(futs).await.into_iter().flatten().collect();
                let Ok(json) = serde_json::to_string(&rows) else {
                    break;
                };
                if socket.send(Message::Text(json.into())).await.is_err() {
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
