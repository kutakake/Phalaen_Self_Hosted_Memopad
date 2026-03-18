use axum::{extract::State, http::StatusCode, Json};
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::Path;

#[derive(Debug, Deserialize)]
pub struct CreateFileRequest {
    pub path: String,
    pub content: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct UpdateFileRequest {
    pub content: String,
}

#[derive(Debug, Serialize)]
pub struct FileEntry {
    pub name: String,
    pub path: String,
    pub is_dir: bool,
    pub children: Option<Vec<FileEntry>>,
}

#[derive(Debug, Serialize)]
pub struct ReadFileResponse {
    pub content: String,
}

fn build_file_entry(path: &Path, base_path: &Path) -> Option<FileEntry> {
    let name = path.file_name()?.to_string_lossy().to_string();
    let is_dir = path.is_dir();
    
    let relative_path = path.strip_prefix(base_path)
        .ok()?
        .to_string_lossy()
        .to_string();

    let children = if is_dir {
        Some(list_directory(path, base_path)?)
    } else {
        None
    };

    Some(FileEntry {
        name,
        path: relative_path,
        is_dir,
        children,
    })
}

fn list_directory(dir: &Path, base_path: &Path) -> Option<Vec<FileEntry>> {
    let entries = fs::read_dir(dir).ok()?;
    
    let mut result = Vec::new();
    for entry in entries.flatten() {
        let path = entry.path();
        if let Some(file_entry) = build_file_entry(&path, base_path) {
            result.push(file_entry);
        }
    }

    // Sort: directories first, then files, alphabetically
    result.sort_by(|a, b| {
        match (a.is_dir, b.is_dir) {
            (true, false) => std::cmp::Ordering::Less,
            (false, true) => std::cmp::Ordering::Greater,
            _ => a.name.cmp(&b.name),
        }
    });

    Some(result)
}

pub async fn list_files(state: State<crate::AppState>) -> Result<Json<Vec<FileEntry>>, StatusCode> {
    let entries = match list_directory(&state.notes_dir, &state.notes_dir) {
        Some(entries) => entries,
        None => return Err(StatusCode::INTERNAL_SERVER_ERROR),
    };

    Ok(Json(entries))
}

pub async fn read_file(
    state: State<crate::AppState>,
    axum::extract::Path(path): axum::extract::Path<String>,
) -> Result<Json<ReadFileResponse>, StatusCode> {
    let decoded_path = percent_encoding::percent_decode_str(&path)
        .decode_utf8()
        .map_err(|_| StatusCode::BAD_REQUEST)?
        .to_string();

    let full_path = state.notes_dir.join(&decoded_path);

    if !full_path.starts_with(&state.notes_dir) {
        return Err(StatusCode::BAD_REQUEST);
    }

    let content = fs::read_to_string(&full_path)
        .map_err(|_| StatusCode::NOT_FOUND)?;

    Ok(Json(ReadFileResponse { content }))
}

pub async fn create_file(
    state: State<crate::AppState>,
    body: Json<CreateFileRequest>,
) -> Result<StatusCode, (StatusCode, String)> {
    let full_path = state.notes_dir.join(&body.path);

    if !full_path.starts_with(&state.notes_dir) {
        return Err((StatusCode::BAD_REQUEST, "Invalid path".to_string()));
    }

    // Check if file already exists
    if full_path.exists() {
        return Err((StatusCode::CONFLICT, format!("File already exists: {}", body.path)));
    }

    // Create parent directories if needed
    if let Some(parent) = full_path.parent() {
        fs::create_dir_all(parent)
            .map_err(|e| (StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
    }

    let content = body.content.clone().unwrap_or_default();
    fs::write(&full_path, &content)
        .map_err(|e| (StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;

    Ok(StatusCode::CREATED)
}

pub async fn update_file(
    state: State<crate::AppState>,
    axum::extract::Path(path): axum::extract::Path<String>,
    body: Json<UpdateFileRequest>,
) -> Result<StatusCode, (StatusCode, String)> {
    let decoded_path = percent_encoding::percent_decode_str(&path)
        .decode_utf8()
        .map_err(|_| (StatusCode::BAD_REQUEST, "Invalid UTF-8".to_string()))?
        .to_string();

    let full_path = state.notes_dir.join(&decoded_path);

    if !full_path.starts_with(&state.notes_dir) {
        return Err((StatusCode::BAD_REQUEST, "Invalid path".to_string()));
    }

    // Create parent directories if needed
    if let Some(parent) = full_path.parent() {
        fs::create_dir_all(parent)
            .map_err(|e| (StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
    }

    fs::write(&full_path, &body.content)
        .map_err(|e| (StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;

    Ok(StatusCode::OK)
}

pub async fn delete_file(
    state: State<crate::AppState>,
    axum::extract::Path(path): axum::extract::Path<String>,
) -> Result<StatusCode, (StatusCode, String)> {
    let decoded_path = percent_encoding::percent_decode_str(&path)
        .decode_utf8()
        .map_err(|_| (StatusCode::BAD_REQUEST, "Invalid UTF-8".to_string()))?
        .to_string();

    let full_path = state.notes_dir.join(&decoded_path);

    if !full_path.starts_with(&state.notes_dir) {
        return Err((StatusCode::BAD_REQUEST, "Invalid path".to_string()));
    }

    if full_path.is_dir() {
        fs::remove_dir_all(&full_path)
            .map_err(|e| (StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
    } else {
        fs::remove_file(&full_path)
            .map_err(|e| (StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
    }

    Ok(StatusCode::OK)
}

pub async fn rename_file(
    state: State<crate::AppState>,
    axum::extract::Path(old_path): axum::extract::Path<String>,
    body: Json<CreateFileRequest>,
) -> Result<StatusCode, (StatusCode, String)> {
    let decoded_old = percent_encoding::percent_decode_str(&old_path).decode_utf8()
        .map_err(|_| (StatusCode::BAD_REQUEST, "Invalid UTF-8".to_string()))?;

    if !decoded_old.is_ascii() {
        return Err((StatusCode::BAD_REQUEST, "Invalid path".to_string()));
    }

    let old_full = state.notes_dir.join(decoded_old.as_ref());
    let new_full = state.notes_dir.join(&body.path);

    if !old_full.starts_with(&state.notes_dir) || !new_full.starts_with(&state.notes_dir) {
        return Err((StatusCode::BAD_REQUEST, "Invalid path".to_string()));
    }

    if new_full.exists() {
        return Err((StatusCode::CONFLICT, format!("File already exists: {}", body.path)));
    }

    fs::rename(&old_full, &new_full)
        .map_err(|e| (StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;

    Ok(StatusCode::OK)
}
