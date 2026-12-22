use std::{sync::Arc, time::Duration};

use axum::{
    Json,
    extract::{
        State,
        ws::{Message, WebSocket, WebSocketUpgrade},
    },
    response::IntoResponse,
};
use sysinfo::System;
use tokio::sync::broadcast;

use crate::{AppState, auth::get_host_identity};

use super::models::SystemInfoResponse;

pub fn spawn_system_collector(state: AppState) -> broadcast::Sender<Arc<str>> {
    let (tx, _) = broadcast::channel::<Arc<str>>(8);
    let tx_task = tx.clone();

    tokio::spawn(async move {
        let mut ticker = tokio::time::interval(Duration::from_secs(2));
        loop {
            ticker.tick().await;
            if tx_task.receiver_count() == 0 {
                continue;
            }
            let json = {
                let mut mon = state.monitor.lock().expect("monitor lock poisoned");
                mon.sample_json()
            };
            let _ = tx_task.send(json);
        }
    });

    tx
}

pub async fn status_handler(State(state): State<AppState>) -> impl IntoResponse {
    let status = {
        let mut mon = state.monitor.lock().expect("monitor lock poisoned");
        mon.sample_cached()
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
    let mut rx = state.system_tx.subscribe();

    // Send latest cached snapshot immediately on connect
    let initial = {
        let mut mon = state.monitor.lock().expect("monitor lock poisoned");
        let _ = mon.sample_cached();
        mon.sample_json()
    };
    if socket.send(Message::Text(initial.to_string().into())).await.is_err() {
        return;
    }

    loop {
        tokio::select! {
            res = rx.recv() => {
                match res {
                    Ok(payload) => {
                        if socket.send(Message::Text(payload.to_string().into())).await.is_err() {
                            break;
                        }
                    }
                    Err(broadcast::error::RecvError::Lagged(_)) => continue,
                    Err(broadcast::error::RecvError::Closed) => break,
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
