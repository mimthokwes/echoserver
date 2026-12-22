use std::{
    collections::HashMap,
    fs,
    path::Path,
    sync::{Arc, Mutex, RwLock},
};

use rand::{RngCore, rngs::OsRng};
use rusqlite::Connection;
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct AppMeta {
    pub title: Option<String>,
    pub icon_url: Option<String>,
}

#[derive(Clone)]
pub struct Db {
    conn: Arc<Mutex<Connection>>,
    settings_cache: Arc<RwLock<HashMap<String, String>>>,
}

impl Db {
    pub fn open(state_dir: &Path) -> Result<Self, String> {
        fs::create_dir_all(state_dir).map_err(|e| format!("failed to create state dir: {e}"))?;
        let db_path = state_dir.join("echoserver.db");
        let conn = Connection::open(&db_path).map_err(|e| format!("failed to open sqlite: {e}"))?;

        conn.execute_batch(
            "
            PRAGMA journal_mode = WAL;
            PRAGMA synchronous = NORMAL;
            PRAGMA busy_timeout = 3000;
            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY CHECK (id = 1),
                username TEXT NOT NULL,
                password_hash TEXT NOT NULL,
                created_at TEXT NOT NULL DEFAULT (datetime('now'))
            );
            CREATE TABLE IF NOT EXISTS settings (
                key TEXT PRIMARY KEY,
                value TEXT NOT NULL
            );
            ",
        )
        .map_err(|e| format!("failed to initialize schema: {e}"))?;

        let mut initial_settings = HashMap::new();
        if let Ok(mut stmt) = conn.prepare("SELECT key, value FROM settings")
            && let Ok(rows) = stmt.query_map([], |row| {
                let k: String = row.get(0)?;
                let v: String = row.get(1)?;
                Ok((k, v))
            })
        {
            for (k, v) in rows.flatten() {
                initial_settings.insert(k, v);
            }
        }

        Ok(Self {
            conn: Arc::new(Mutex::new(conn)),
            settings_cache: Arc::new(RwLock::new(initial_settings)),
        })
    }

    pub fn get_or_create_jwt_secret(&self) -> Result<String, String> {
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        let existing: Option<String> = conn
            .query_row(
                "SELECT value FROM settings WHERE key = 'jwt_secret'",
                [],
                |row| row.get(0),
            )
            .ok();

        if let Some(secret) = existing {
            return Ok(secret);
        }

        let mut bytes = [0u8; 32];
        OsRng.fill_bytes(&mut bytes);
        let secret = bytes.iter().map(|b| format!("{b:02x}")).collect::<String>();
        conn.execute(
            "INSERT INTO settings (key, value) VALUES ('jwt_secret', ?1)",
            [&secret],
        )
        .map_err(|e| format!("failed to persist jwt_secret: {e}"))?;

        Ok(secret)
    }

    pub fn get_admin_user(&self) -> Result<Option<(String, String)>, String> {
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        let mut stmt = conn
            .prepare("SELECT username, password_hash FROM users WHERE id = 1")
            .map_err(|e| e.to_string())?;

        let mut rows = stmt.query([]).map_err(|e| e.to_string())?;
        if let Some(row) = rows.next().map_err(|e| e.to_string())? {
            let username: String = row.get(0).map_err(|e| e.to_string())?;
            let hash: String = row.get(1).map_err(|e| e.to_string())?;
            Ok(Some((username, hash)))
        } else {
            Ok(None)
        }
    }

    pub fn create_admin_user(&self, username: &str, password_hash: &str) -> Result<(), String> {
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        conn.execute(
            "INSERT INTO users (id, username, password_hash) VALUES (1, ?1, ?2)",
            [username, password_hash],
        )
        .map_err(|e| format!("failed to create admin user: {e}"))?;
        Ok(())
    }

    pub fn update_admin_username(&self, username: &str) -> Result<(), String> {
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        conn.execute("UPDATE users SET username = ?1 WHERE id = 1", [username])
            .map_err(|e| format!("failed to update username: {e}"))?;
        Ok(())
    }

    pub fn update_admin_password(&self, password_hash: &str) -> Result<(), String> {
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        conn.execute(
            "UPDATE users SET password_hash = ?1 WHERE id = 1",
            [password_hash],
        )
        .map_err(|e| format!("failed to update password: {e}"))?;
        Ok(())
    }

    pub fn get_setting(&self, key: &str) -> Option<String> {
        if let Ok(cache) = self.settings_cache.read() {
            return cache.get(key).cloned();
        }
        let conn = self.conn.lock().ok()?;
        conn.query_row("SELECT value FROM settings WHERE key = ?1", [key], |row| {
            row.get(0)
        })
        .ok()
    }

    pub fn set_setting(&self, key: &str, value: &str) -> Result<(), String> {
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        conn.execute(
            "INSERT INTO settings (key, value) VALUES (?1, ?2)
             ON CONFLICT(key) DO UPDATE SET value = excluded.value",
            [key, value],
        )
        .map_err(|e| format!("failed to save setting {key}: {e}"))?;
        drop(conn);
        if let Ok(mut cache) = self.settings_cache.write() {
            cache.insert(key.to_string(), value.to_string());
        }
        Ok(())
    }

    pub fn get_all_app_meta(&self) -> HashMap<String, AppMeta> {
        let mut map = HashMap::new();
        let Ok(conn) = self.conn.lock() else {
            return map;
        };
        let Ok(mut stmt) =
            conn.prepare("SELECT key, value FROM settings WHERE key LIKE 'app_meta:%'")
        else {
            return map;
        };
        let Ok(rows) = stmt.query_map([], |row| {
            let k: String = row.get(0)?;
            let v: String = row.get(1)?;
            Ok((k, v))
        }) else {
            return map;
        };
        for row in rows.flatten() {
            if let Some(app_id) = row.0.strip_prefix("app_meta:")
                && let Ok(meta) = serde_json::from_str::<AppMeta>(&row.1)
            {
                map.insert(app_id.to_string(), meta);
            }
        }
        map
    }

    pub fn set_app_meta(
        &self,
        app_id: &str,
        title: Option<&str>,
        icon_url: Option<&str>,
    ) -> Result<(), String> {
        let clean_title = title.map(str::trim).filter(|s| !s.is_empty()).map(str::to_string);
        let clean_icon = icon_url.map(str::trim).filter(|s| !s.is_empty()).map(str::to_string);
        let key = format!("app_meta:{app_id}");

        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        if clean_title.is_none() && clean_icon.is_none() {
            conn.execute("DELETE FROM settings WHERE key = ?1", [&key])
                .map_err(|e| format!("failed to clear app meta: {e}"))?;
            return Ok(());
        }

        let meta = AppMeta {
            title: clean_title,
            icon_url: clean_icon,
        };
        let raw = serde_json::to_string(&meta).map_err(|e| e.to_string())?;
        conn.execute(
            "INSERT INTO settings (key, value) VALUES (?1, ?2)
             ON CONFLICT(key) DO UPDATE SET value = excluded.value",
            [&key, &raw],
        )
        .map_err(|e| format!("failed to save app meta: {e}"))?;
        Ok(())
    }
}
