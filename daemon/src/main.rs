mod config;
mod embed;

use std::net::SocketAddr;

use axum::{Json, Router, routing::get};
use clap::Parser;
use serde::Serialize;
use tower_http::{cors::CorsLayer, trace::TraceLayer};
use tracing_subscriber::{EnvFilter, layer::SubscriberExt, util::SubscriberInitExt};

use crate::config::AppConfig;

#[derive(Serialize)]
struct HealthResponse {
    status: &'static str,
    version: &'static str,
    arch: &'static str,
}

async fn health_handler() -> Json<HealthResponse> {
    Json(HealthResponse {
        status: "ok",
        version: env!("CARGO_PKG_VERSION"),
        arch: std::env::consts::ARCH,
    })
}

#[tokio::main]
async fn main() {
    tracing_subscriber::registry()
        .with(EnvFilter::try_from_default_env().unwrap_or_else(|_| "dockrad=info,tower_http=info".into()))
        .with(tracing_subscriber::fmt::layer())
        .init();

    let cfg = AppConfig::parse();
    let addr: SocketAddr = format!("{}:{}", cfg.host, cfg.port)
        .parse()
        .expect("invalid host/port");

    tracing::info!(
        "Starting Dockra v{} ({}) on http://{}",
        env!("CARGO_PKG_VERSION"),
        std::env::consts::ARCH,
        addr
    );
    tracing::info!(
        "Data dir: {:?} | Stacks dir: {:?}",
        cfg.data_dir,
        cfg.resolved_stacks_dir()
    );

    let api_routes = Router::new().route("/health", get(health_handler));

    let app = Router::new()
        .nest("/api", api_routes)
        .fallback(embed::static_handler)
        .layer(CorsLayer::permissive())
        .layer(TraceLayer::new_for_http());

    let listener = tokio::net::TcpListener::bind(addr)
        .await
        .expect("failed to bind address");

    axum::serve(listener, app)
        .with_graceful_shutdown(shutdown_signal())
        .await
        .expect("server error");
}

async fn shutdown_signal() {
    let _ = tokio::signal::ctrl_c().await;
    tracing::info!("Shutdown signal received, stopping dockrad...");
}
