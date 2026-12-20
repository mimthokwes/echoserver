use axum::{
    extract::{
        Path,
        ws::{Message, WebSocket, WebSocketUpgrade},
    },
    response::IntoResponse,
};
use bollard::{Docker, container::LogsOptions};
use futures_util::StreamExt;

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
