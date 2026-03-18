use axum::{
    extract::State,
    http::{header, StatusCode},
    response::IntoResponse,
    Json,
};
use serde::{Deserialize, Serialize};
use std::sync::atomic::{AtomicU64, Ordering};

pub static SESSION_COUNTER: AtomicU64 = AtomicU64::new(1);

#[derive(Debug, Deserialize)]
pub struct LoginRequest {
    pub password: String,
}

#[derive(Debug, Serialize)]
pub struct LoginResponse {
    pub success: bool,
    pub message: Option<String>,
}

pub fn generate_session_cookie() -> String {
    let id = SESSION_COUNTER.fetch_add(1, Ordering::SeqCst);
    format!("session_{}", id)
}

pub async fn login(state: State<crate::AppState>, body: Json<LoginRequest>) -> impl IntoResponse {
    if body.password == state.password {
        let session_id = generate_session_cookie();
        
        (
            StatusCode::OK,
            [
                (header::SET_COOKIE, format!("session={}; Path=/; HttpOnly", session_id)),
            ],
            Json(LoginResponse {
                success: true,
                message: None,
            }),
        )
    } else {
        (
            StatusCode::UNAUTHORIZED,
            [(header::SET_COOKIE, "".to_string())],
            Json(LoginResponse {
                success: false,
                message: Some("パスワードが正しくありません".to_string()),
            }),
        )
    }
}

pub async fn logout() -> impl IntoResponse {
    (
        StatusCode::OK,
        [
            (header::SET_COOKIE, "session=; Path=/; Max-Age=0"),
        ],
    )
}

pub fn get_session_from_cookies(headers: &axum::http::HeaderMap) -> Option<String> {
    headers
        .get(header::COOKIE)
        .and_then(|v| v.to_str().ok())
        .and_then(|cookies| {
            cookies
                .split(';')
                .find_map(|cookie| {
                    let cookie = cookie.trim();
                    if cookie.starts_with("session=") {
                        Some(cookie[8..].to_string())
                    } else {
                        None
                    }
                })
        })
}

pub fn require_session(headers: &axum::http::HeaderMap) -> Result<(), axum::response::Response> {
    get_session_from_cookies(headers).map(|_| ()).ok_or_else(|| {
        (
            StatusCode::UNAUTHORIZED,
            Json(serde_json::json!({"error": "セッションが見つかりません"})),
        )
            .into_response()
    })
}
