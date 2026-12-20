use std::time::Duration;

use axum::{
    Json,
    extract::{
        State,
        ws::{Message, WebSocket, WebSocketUpgrade},
    },
    response::IntoResponse,
};
use sysinfo::System;

use crate::{AppState, auth::get_host_identity};

use super::models::SystemInfoResponse;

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
