use std::path::PathBuf;

use clap::Parser;

#[derive(Debug, Clone, Parser)]
#[command(name = "echoserverd", about = "EchoServer self-hosted home server & Docker daemon")]
pub struct AppConfig {
    /// Port for the WebUI and API server
    #[arg(short, long, env = "ECHOSERVER_PORT", default_value_t = 7000)]
    pub port: u16,

    /// Bind host address
    #[arg(long, env = "ECHOSERVER_HOST", default_value = "0.0.0.0")]
    pub host: String,

    /// Root data directory (e.g. /DATA on STB, ./data in dev)
    #[arg(long, env = "ECHOSERVER_DATA_DIR", default_value = "/DATA")]
    pub data_dir: PathBuf,

    /// Directory for Docker Compose stacks (defaults to <data_dir>/Stacks)
    #[arg(long, env = "ECHOSERVER_STACKS_DIR")]
    pub stacks_dir: Option<PathBuf>,

    /// Directory for EchoServer state/database (defaults to <data_dir>/.echoserver)
    #[arg(long, env = "ECHOSERVER_STATE_DIR")]
    pub state_dir: Option<PathBuf>,
}

impl AppConfig {
    pub fn resolved_stacks_dir(&self) -> PathBuf {
        self.stacks_dir
            .clone()
            .unwrap_or_else(|| self.data_dir.join("Stacks"))
    }

    pub fn resolved_state_dir(&self) -> PathBuf {
        self.state_dir
            .clone()
            .unwrap_or_else(|| self.data_dir.join(".echoserver"))
    }
}
