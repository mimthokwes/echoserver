use std::{
    collections::HashMap,
    path::{Path, PathBuf},
};

use tokio::process::Command;

use super::models::{EnvVar, PortMapping, VolumeMapping};

#[derive(Debug, Clone)]
pub(super) struct ComposeTarget {
    pub project: Option<String>,
    pub working_dir: PathBuf,
    pub config_files: Vec<PathBuf>,
}

const COMPOSE_FILENAMES: [&str; 4] = [
    "docker-compose.yml",
    "docker-compose.yaml",
    "compose.yml",
    "compose.yaml",
];

pub(super) fn find_compose_dir(stacks_dir: &Path, app_id: &str) -> Option<PathBuf> {
    if app_id.contains("..") || app_id.contains('/') || app_id.contains('\\') {
        return None;
    }
    let dir = stacks_dir.join(app_id);
    if dir.is_dir() && COMPOSE_FILENAMES.iter().any(|name| dir.join(name).exists()) {
        Some(dir)
    } else {
        None
    }
}

pub(super) fn find_compose_file(stacks_dir: &Path, app_id: &str) -> Option<PathBuf> {
    let dir = find_compose_dir(stacks_dir, app_id)?;
    COMPOSE_FILENAMES
        .iter()
        .map(|name| dir.join(name))
        .find(|p| p.exists())
}

pub(super) fn resolve_compose_target_from_labels(
    labels: &HashMap<String, String>,
) -> Option<ComposeTarget> {
    let project = labels.get("com.docker.compose.project")?.trim();
    if project.is_empty() {
        return None;
    }

    let working_dir = labels
        .get("com.docker.compose.project.working_dir")
        .map(|s| s.trim())
        .filter(|s| !s.is_empty())
        .map(PathBuf::from);

    let config_files: Vec<PathBuf> = labels
        .get("com.docker.compose.project.config_files")
        .map(|raw| {
            raw.split(',')
                .map(str::trim)
                .filter(|s| !s.is_empty())
                .map(|s| {
                    let p = PathBuf::from(s);
                    if p.is_absolute() {
                        p
                    } else if let Some(ref wd) = working_dir {
                        wd.join(p)
                    } else {
                        p
                    }
                })
                .filter(|p| p.is_file())
                .collect()
        })
        .unwrap_or_default();

    let dir = match working_dir {
        Some(wd) if wd.is_dir() => wd,
        _ => config_files.first()?.parent()?.to_path_buf(),
    };

    let has_compose_file = !config_files.is_empty()
        || COMPOSE_FILENAMES.iter().any(|name| dir.join(name).is_file());

    if !has_compose_file {
        return None;
    }

    Some(ComposeTarget {
        project: Some(project.to_string()),
        working_dir: dir,
        config_files,
    })
}

async fn run_compose_cmd(mut cmd: Command) -> Result<String, String> {
    let out = cmd
        .output()
        .await
        .map_err(|e| format!("failed to run docker compose: {e}"))?;

    let stdout = String::from_utf8_lossy(&out.stdout);
    let stderr = String::from_utf8_lossy(&out.stderr);

    if out.status.success() {
        let combined = match (stdout.trim(), stderr.trim()) {
            ("", "") => String::new(),
            (a, "") => a.to_string(),
            ("", b) => b.to_string(),
            (a, b) => format!("{a}\n{b}"),
        };
        Ok(combined)
    } else {
        let err = stderr.trim();
        if err.is_empty() {
            Err(stdout.trim().to_string())
        } else {
            Err(err.to_string())
        }
    }
}

pub(super) async fn run_compose(dir: &Path, args: &[&str]) -> Result<String, String> {
    let mut cmd = Command::new("docker");
    cmd.arg("compose").args(args).current_dir(dir);
    run_compose_cmd(cmd).await
}

pub(super) async fn run_compose_target(
    target: &ComposeTarget,
    args: &[&str],
) -> Result<String, String> {
    let mut cmd = Command::new("docker");
    cmd.arg("compose");
    if let Some(ref project) = target.project {
        cmd.arg("-p").arg(project);
    }
    cmd.arg("--project-directory").arg(&target.working_dir);
    for file in &target.config_files {
        cmd.arg("-f").arg(file);
    }
    cmd.args(args).current_dir(&target.working_dir);
    run_compose_cmd(cmd).await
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

#[cfg(test)]
mod tests {
    use super::*;
    use std::time::{SystemTime, UNIX_EPOCH};

    fn make_temp_dir(label: &str) -> PathBuf {
        let nanos = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap()
            .as_nanos();
        let dir = std::env::temp_dir().join(format!("echoserver_{label}_{nanos}"));
        std::fs::create_dir_all(&dir).unwrap();
        dir
    }

    #[test]
    fn resolves_external_compose_labels_with_multiple_files() {
        let dir = make_temp_dir("compose_ext");
        let base = dir.join("docker-compose.yml");
        let override_f = dir.join("compose.override.yml");
        std::fs::write(&base, "services: {}").unwrap();
        std::fs::write(&override_f, "services: {}").unwrap();

        let mut labels = HashMap::new();
        labels.insert("com.docker.compose.project".into(), "ladger".into());
        labels.insert(
            "com.docker.compose.project.working_dir".into(),
            dir.to_string_lossy().into_owned(),
        );
        labels.insert(
            "com.docker.compose.project.config_files".into(),
            format!("{},compose.override.yml", base.display()),
        );

        let target = resolve_compose_target_from_labels(&labels).expect("should resolve");
        assert_eq!(target.project.as_deref(), Some("ladger"));
        assert_eq!(target.working_dir, dir);
        assert_eq!(target.config_files, vec![base, override_f]);

        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn returns_none_when_compose_files_missing() {
        let dir = make_temp_dir("compose_missing");
        let mut labels = HashMap::new();
        labels.insert("com.docker.compose.project".into(), "ladger".into());
        labels.insert(
            "com.docker.compose.project.working_dir".into(),
            dir.to_string_lossy().into_owned(),
        );

        assert!(resolve_compose_target_from_labels(&labels).is_none());

        let _ = std::fs::remove_dir_all(&dir);
    }
}
