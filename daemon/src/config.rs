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

    /// Directory for EchoServer state/database (defaults to /var/lib/echoserver, or <data_dir>/.echoserver in non-root dev)
    #[arg(long, env = "ECHOSERVER_STATE_DIR")]
    pub state_dir: Option<PathBuf>,

    /// Directory for EchoServer temporary caches like thumbnails (defaults to /var/cache/echoserver, or system temp dir in non-root dev)
    #[arg(long, env = "ECHOSERVER_CACHE_DIR")]
    pub cache_dir: Option<PathBuf>,
}

impl AppConfig {
    pub fn resolved_stacks_dir(&self) -> PathBuf {
        self.stacks_dir
            .clone()
            .unwrap_or_else(|| self.data_dir.join("Stacks"))
    }

    pub fn resolved_state_dir(&self) -> PathBuf {
        if let Some(ref dir) = self.state_dir {
            return dir.clone();
        }
        let system_dir = PathBuf::from("/var/lib/echoserver");
        if is_dir_writable(&system_dir) {
            return system_dir;
        }
        self.data_dir.join(".echoserver")
    }

    pub fn resolved_cache_dir(&self) -> PathBuf {
        if let Some(ref dir) = self.cache_dir {
            return dir.clone();
        }
        let system_dir = PathBuf::from("/var/cache/echoserver");
        if is_dir_writable(&system_dir) {
            return system_dir;
        }
        std::env::temp_dir().join("echoserver-cache")
    }
}

/// Checks whether a system directory exists or can be created and written to by the current user.
fn is_dir_writable(dir: &std::path::Path) -> bool {
    if !dir.exists() && std::fs::create_dir_all(dir).is_err() {
        return false;
    }
    let probe = dir.join(format!(".echoserver-write-probe-{}", std::process::id()));
    match std::fs::OpenOptions::new()
        .write(true)
        .create_new(true)
        .open(&probe)
    {
        Ok(_) => {
            let _ = std::fs::remove_file(&probe);
            true
        }
        Err(_) => false,
    }
}
