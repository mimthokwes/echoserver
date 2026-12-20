use std::path::{Path, PathBuf};

use tokio::process::Command;

use super::models::{EnvVar, PortMapping, VolumeMapping};

pub(super) fn find_compose_dir(stacks_dir: &Path, app_id: &str) -> Option<PathBuf> {
    if app_id.contains("..") || app_id.contains('/') || app_id.contains('\\') {
        return None;
    }
    let dir = stacks_dir.join(app_id);
    if dir.is_dir()
        && (dir.join("docker-compose.yml").exists()
            || dir.join("docker-compose.yaml").exists()
            || dir.join("compose.yml").exists())
    {
        Some(dir)
    } else {
        None
    }
}

pub(super) fn find_compose_file(stacks_dir: &Path, app_id: &str) -> Option<PathBuf> {
    let dir = find_compose_dir(stacks_dir, app_id)?;
    for name in ["docker-compose.yml", "docker-compose.yaml", "compose.yml"] {
        let p = dir.join(name);
        if p.exists() {
            return Some(p);
        }
    }
    None
}

pub(super) async fn run_compose(dir: &Path, args: &[&str]) -> Result<String, String> {
    let out = Command::new("docker")
        .arg("compose")
        .args(args)
        .current_dir(dir)
        .output()
        .await
        .map_err(|e| format!("failed to run docker compose: {e}"))?;

    if out.status.success() {
        Ok(String::from_utf8_lossy(&out.stdout).to_string())
    } else {
        Err(String::from_utf8_lossy(&out.stderr).trim().to_string())
    }
}

pub(super) fn parse_port_str(s: &str) -> PortMapping {
    let (base, proto) = if let Some((b, p)) = s.rsplit_once('/') {
        (b, p.to_uppercase())
    } else {
        (s, "TCP".to_string())
    };
    let parts: Vec<&str> = base.split(':').collect();
    match parts.len() {
        1 => PortMapping {
            host: parts[0].to_string(),
            container: parts[0].to_string(),
            protocol: proto,
        },
        2 => PortMapping {
            host: parts[0].to_string(),
            container: parts[1].to_string(),
            protocol: proto,
        },
        _ => PortMapping {
            host: parts[parts.len() - 2].to_string(),
            container: parts[parts.len() - 1].to_string(),
            protocol: proto,
        },
    }
}

pub(super) fn parse_volume_str(s: &str) -> VolumeMapping {
    let mut parts = s.splitn(3, ':');
    let host = parts.next().unwrap_or_default().to_string();
    let container = parts.next().unwrap_or_default().to_string();
    VolumeMapping { host, container }
}

pub(super) fn apply_service_config(
    target: &mut serde_yaml::Mapping,
    ports: Vec<PortMapping>,
    volumes: Vec<VolumeMapping>,
    environment: Vec<EnvVar>,
) {
    let port_seq: Vec<serde_yaml::Value> = ports
        .into_iter()
        .filter(|p| !p.host.trim().is_empty() && !p.container.trim().is_empty())
        .map(|p| {
            let proto = p.protocol.trim().to_lowercase();
            let entry = if proto == "udp" {
                format!("{}:{}/udp", p.host.trim(), p.container.trim())
            } else {
                format!("{}:{}", p.host.trim(), p.container.trim())
            };
            serde_yaml::Value::String(entry)
        })
        .collect();
    if port_seq.is_empty() {
        target.remove(&serde_yaml::Value::String("ports".to_string()));
    } else {
        target.insert(
            serde_yaml::Value::String("ports".to_string()),
            serde_yaml::Value::Sequence(port_seq),
        );
    }

    let vol_seq: Vec<serde_yaml::Value> = volumes
        .into_iter()
        .filter(|v| !v.host.trim().is_empty() && !v.container.trim().is_empty())
        .map(|v| serde_yaml::Value::String(format!("{}:{}", v.host.trim(), v.container.trim())))
        .collect();
    if vol_seq.is_empty() {
        target.remove(&serde_yaml::Value::String("volumes".to_string()));
    } else {
        target.insert(
            serde_yaml::Value::String("volumes".to_string()),
            serde_yaml::Value::Sequence(vol_seq),
        );
    }

    let mut env_map = serde_yaml::Mapping::new();
    for env in environment {
        if !env.key.trim().is_empty() {
            env_map.insert(
                serde_yaml::Value::String(env.key.trim().to_string()),
                serde_yaml::Value::String(env.value),
            );
        }
    }
    if env_map.is_empty() {
        target.remove(&serde_yaml::Value::String("environment".to_string()));
    } else {
        target.insert(
            serde_yaml::Value::String("environment".to_string()),
            serde_yaml::Value::Mapping(env_map),
        );
    }
}
