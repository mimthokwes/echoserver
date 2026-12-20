use serde::{Deserialize, Serialize};

#[derive(Serialize)]
pub struct FileLocation {
    pub id: String,
    pub label: String,
    pub path: String,
    pub kind: &'static str, // "shortcut" | "external"
    pub size_label: Option<String>,
}

#[derive(Serialize)]
pub struct LocationsResponse {
    pub shortcuts: Vec<FileLocation>,
    pub externals: Vec<FileLocation>,
    pub used_bytes: u64,
    pub total_bytes: u64,
}

#[derive(Serialize)]
pub struct FileEntry {
    pub name: String,
    pub path: String,
    pub is_dir: bool,
    pub size: u64,
    pub item_count: Option<usize>,
    pub ext: String,
}

#[derive(Serialize)]
pub struct ListFilesResponse {
    pub path: String,
    pub entries: Vec<FileEntry>,
}

#[derive(Deserialize)]
pub struct PathQuery {
    pub path: Option<String>,
    pub thumb: Option<String>,
}

#[derive(Deserialize)]
pub struct CreateFolderRequest {
    pub parent: String,
    pub name: String,
}

#[derive(Deserialize)]
pub struct RenameRequest {
    pub path: String,
    pub new_name: String,
}

#[derive(Deserialize)]
pub struct CopyRequest {
    pub path: String,
    pub dest_dir: Option<String>,
}

#[derive(Deserialize)]
pub struct DeleteRequest {
    pub paths: Vec<String>,
}

#[derive(Deserialize)]
pub struct EjectRequest {
    pub mount_point: String,
}

#[derive(Deserialize)]
pub struct SaveContentRequest {
    pub path: String,
    pub content: String,
}
