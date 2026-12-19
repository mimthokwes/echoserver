use axum::{
    extract::{
        Path,
        ws::{Message, WebSocket, WebSocketUpgrade},
    },
    response::IntoResponse,
};
use bollard::{
    Docker,
    container::LogsOptions,
    exec::{CreateExecOptions, ResizeExecOptions, StartExecResults},
};
use futures_util::{SinkExt, StreamExt};
use serde::Deserialize;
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
