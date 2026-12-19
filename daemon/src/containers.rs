use axum::{
    extract::{
        Path,
        ws::{Message, WebSocket, WebSocketUpgrade},
    },
    response::IntoResponse,
};
use bollard::{
    Docker,
    container::{ListContainersOptions, LogsOptions, StatsOptions},
    exec::{CreateExecOptions, ResizeExecOptions, StartExecResults},
};
use futures_util::{SinkExt, StreamExt, future::join_all};
use serde::{Deserialize, Serialize};
use tokio::io::AsyncWriteExt;

pub async fn logs_ws_handler(
    ws: WebSocketUpgrade,
    Path(container_id): Path<String>,
) -> impl IntoResponse {
    ws.on_upgrade(move |socket| handle_logs_ws(socket, container_id))
}

async fn handle_logs_ws(mut socket: WebSocket, container_id: String) {
    let Ok(docker) = Docker::connect_with_local_defaults() else {
        let _ = socket
            .send(Message::Text("Docker daemon unavailable\n".into()))
            .await;
        return;
    };

    let mut stream = docker.logs(
        &container_id,
        Some(LogsOptions::<String> {
            follow: true,
            stdout: true,
            stderr: true,
            tail: "200".to_string(),
            ..Default::default()
        }),
    );

    loop {
        tokio::select! {
            item = stream.next() => {
                match item {
                    Some(Ok(output)) => {
                        let text = String::from_utf8_lossy(&output.into_bytes()).to_string();
                        if socket.send(Message::Text(text.into())).await.is_err() {
                            break;
                        }
                    }
                    Some(Err(e)) => {
                        let _ = socket.send(Message::Text(format!("[error] {e}\n").into())).await;
                        break;
                    }
                    None => break,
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

#[derive(Deserialize)]
struct ResizePayload {
    #[serde(rename = "type")]
    kind: String,
    cols: u16,
    rows: u16,
}

pub async fn exec_ws_handler(
    ws: WebSocketUpgrade,
    Path(container_id): Path<String>,
) -> impl IntoResponse {
    ws.on_upgrade(move |socket| handle_exec_ws(socket, container_id))
}

async fn handle_exec_ws(mut socket: WebSocket, container_id: String) {
    let Ok(docker) = Docker::connect_with_local_defaults() else {
        let _ = socket
            .send(Message::Text("Docker daemon unavailable\r\n".into()))
            .await;
        return;
    };

    let exec = match docker
        .create_exec(
            &container_id,
            CreateExecOptions {
                attach_stdin: Some(true),
                attach_stdout: Some(true),
                attach_stderr: Some(true),
                tty: Some(true),
                cmd: Some(vec![
                    "/bin/sh",
                    "-c",
                    "if command -v bash >/dev/null 2>&1; then exec bash; else exec sh; fi",
                ]),
                ..Default::default()
            },
        )
        .await
    {
        Ok(e) => e,
        Err(e) => {
            let _ = socket
                .send(Message::Text(format!("Failed to create exec: {e}\r\n").into()))
                .await;
            return;
        }
    };

    let exec_id = exec.id;
    let Ok(StartExecResults::Attached { mut output, mut input }) =
        docker.start_exec(&exec_id, None).await
    else {
        let _ = socket
            .send(Message::Text("Failed to attach to container shell\r\n".into()))
            .await;
        return;
    };

    let (mut ws_tx, mut ws_rx) = socket.split();

    let out_task = tokio::spawn(async move {
        while let Some(Ok(chunk)) = output.next().await {
            let bytes = chunk.into_bytes();
            let text = String::from_utf8_lossy(&bytes).to_string();
            if ws_tx.send(Message::Text(text.into())).await.is_err() {
                break;
            }
        }
    });

    while let Some(Ok(msg)) = ws_rx.next().await {
        match msg {
            Message::Text(txt) => {
                if let Ok(resize) = serde_json::from_str::<ResizePayload>(&txt)
                    && resize.kind == "resize"
                {
                    let _ = docker
                        .resize_exec(
                            &exec_id,
                            ResizeExecOptions {
                                height: resize.rows,
                                width: resize.cols,
                            },
                        )
                        .await;
                    continue;
                }
                if input.write_all(txt.as_bytes()).await.is_err() {
                    break;
                }
            }
            Message::Binary(bin) => {
                if input.write_all(&bin).await.is_err() {
                    break;
                }
            }
            Message::Close(_) => break,
            _ => {}
        }
    }

    out_task.abort();
}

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
