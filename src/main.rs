mod auth;
mod file_ops;
mod ws;

use axum::{
    routing::{get, post},
    response::{IntoResponse, Redirect},
    http::{StatusCode, header},
    Router,
};
use serde::{Deserialize, Serialize};
use std::path::PathBuf;
use std::sync::Arc;
use tokio::net::TcpListener;
use notify::{RecommendedWatcher, RecursiveMode, Watcher};

#[derive(Clone)]
struct AppState {
    password: String,
    notes_dir: PathBuf,
    ws_state: Arc<ws::WsState>,
}

#[derive(Debug, Deserialize, Serialize)]
struct Config {
    password: String,
}

const CONFIG_DIR: &str = ".phalaen";
const CONFIG_FILE: &str = "config.json";

fn load_or_create_config() -> Result<String, Box<dyn std::error::Error>> {
    let config_path = PathBuf::from(CONFIG_DIR).join(CONFIG_FILE);

    if !std::fs::exists(&config_path)? {
        println!("初回起動です。パスワードを設定してください:");

        let mut input = String::new();
        std::io::stdin().read_line(&mut input)?;
        let password = input.trim().to_string();

        if password.is_empty() {
            return Err("パスワードが空です".into());
        }

        std::fs::create_dir_all(CONFIG_DIR)?;

        let config = Config { password: password.clone() };
        std::fs::write(&config_path, serde_json::to_string_pretty(&config)?)?;

        Ok(password)
    } else {
        let content = std::fs::read_to_string(&config_path)?;
        let config: Config = serde_json::from_str(&content)?;
        Ok(config.password)
    }
}

#[tokio::main]
async fn main() {
    // Load configuration
    let password = match load_or_create_config() {
        Ok(p) => p,
        Err(e) => {
            eprintln!("設定の読み込みに失敗しました：{}", e);
            std::process::exit(1);
        }
    };

    // Get notes directory from environment or use default
    let notes_dir: PathBuf = std::env::var("PHALAEN_NOTES_DIR")
        .unwrap_or_else(|_| "notes".to_string())
        .into();

    // Create notes directory if it doesn't exist
    std::fs::create_dir_all(&notes_dir).expect("Failed to create notes directory");

    let ws_state = Arc::new(ws::WsState::new());

    // Start file watcher
    start_file_watcher(notes_dir.clone(), ws_state.clone());

    let state = AppState { password, notes_dir, ws_state };

    // Build router
    let app = Router::new()
        .route("/api/login", post(auth::login))
        .route("/api/logout", get(auth::logout))
        .route("/login", get(serve_login))
        .route("/api/files", get(file_ops::list_files).post(file_ops::create_file))
        .route("/api/files/:path",
            axum::routing::get(file_ops::read_file)
                .put(file_ops::update_file)
                .delete(file_ops::delete_file)
                .patch(file_ops::rename_file)
        )
        .route("/ws", get(ws::handle_ws))
        .route("/", get(serve_index))
        .route("/*path", get(serve_static_file))
        .fallback(get(serve_index))
        .with_state(state.clone())
        .layer(axum::middleware::from_fn_with_state(
            state,
            auth_middleware,
        ));

    // Start server
    let port = std::env::var("PHALAEN_PORT").unwrap_or_else(|_| "3000".to_string());
    let addr = format!("0.0.0.0:{}", port);

    println!("Phalaen を起動中...");
    println!("URL: http://{}", addr);

    let listener = TcpListener::bind(&addr).await.unwrap();
    axum::serve(listener, app).await.unwrap();
}

async fn serve_index() -> impl IntoResponse {
    let content = std::fs::read_to_string("static/index.html")
        .unwrap_or_else(|_| "<h1>Phalaen</h1>".to_string());

    axum::response::Html(content)
}

async fn serve_login() -> impl IntoResponse {
    axum::response::Html(get_login_html())
}

async fn serve_static_file(
    axum::extract::Path(path): axum::extract::Path<String>,
) -> impl IntoResponse {
    let static_path = format!("static/{}", path);

    // Try to read the file
    match std::fs::read(&static_path) {
        Ok(bytes) => {
            let content_type = get_content_type(&path);
            (
                [(
                    header::CONTENT_TYPE,
                    content_type,
                )],
                bytes,
            ).into_response()
        }
        Err(_) => {
            // File not found, return 404
            StatusCode::NOT_FOUND.into_response()
        }
    }
}

fn get_content_type(path: &str) -> &'static str {
    match path.rsplit('.').next() {
        Some("css") => "text/css",
        Some("js") => "application/javascript",
        Some("html") | Some("htm") => "text/html",
        Some("json") => "application/json",
        Some("png") => "image/png",
        Some("jpg") | Some("jpeg") => "image/jpeg",
        Some("gif") => "image/gif",
        Some("svg") => "image/svg+xml",
        Some("ico") => "image/x-icon",
        _ => "text/plain",
    }
}

async fn auth_middleware(
    _state: axum::extract::State<AppState>,
    req: axum::http::Request<axum::body::Body>,
    next: axum::middleware::Next,
) -> impl axum::response::IntoResponse {
    let path = req.uri().path();

    // Skip auth for login endpoint and WebSocket
    if path == "/api/login" || path == "/login" || path.starts_with("/ws") {
        return next.run(req).await;
    }

    // Check session cookie
    let headers = req.headers();
    if auth::get_session_from_cookies(headers).is_some() {
        return next.run(req).await;
    }

    // Redirect to login page for non-API routes
    if !path.starts_with("/api/") {
        return Redirect::to("/login").into_response();
    }

    // For API routes, return 401
    StatusCode::UNAUTHORIZED.into_response()
}

fn start_file_watcher(notes_dir: PathBuf, ws_state: Arc<ws::WsState>) {
    let notes_dir_clone = notes_dir.clone();

    std::thread::spawn(move || {
        // Create a dedicated runtime for this thread
        let rt = tokio::runtime::Runtime::new().expect("Tokio ランタイムの作成に失敗しました");

        let config = notify::Config::default().with_compare_contents(false);

let mut watcher: RecommendedWatcher = Watcher::new(
            move |res| {
                let event: notify::Event = match res {
                    Ok(e) => e,
                    Err(e) => {
                        eprintln!("ファイル監視エラー：{}", e);
                        return;
                    }
                };

                for event_path in event.paths {
                    if let Some(path_str) = event_path.to_str() {
                        // Get relative path from notes_dir
                        let rel_path_buf = std::path::PathBuf::from(path_str);
                        let rel_path = rel_path_buf.strip_prefix(&notes_dir_clone)
                            .map(|p| p.to_string_lossy().to_string())
                            .unwrap_or_else(|_| {
                                // Fallback: try to extract filename if strip_prefix fails
                                path_str.split('/').last().unwrap_or(path_str).to_string()
                            });

                        let action = match event.kind {
                            notify::EventKind::Create(_) => "created",
                            notify::EventKind::Modify(_) => "modified",
                            notify::EventKind::Remove(_) => "removed",
                            notify::EventKind::Access(_) | notify::EventKind::Any | notify::EventKind::Other => "changed",
                        };

                        let ws_event = ws::file_change_event(&rel_path, action);
                        
                        // Broadcast to all connected clients using the runtime
                        let ws_state_clone = ws_state.clone();
                        rt.spawn(async move {
                            ws_state_clone.broadcast(ws_event).await;
                        });
                    }
                }
            },
            config,
        ).expect("ウォッチャーの作成に失敗しました");

        // Watch the notes directory recursively
        watcher.watch(&notes_dir, RecursiveMode::Recursive)
            .expect("ディレクトリの監視を開始できませんでした");

        println!("ファイルシステムを監視中：{}", notes_dir.display());

        // Keep the watcher alive
        std::thread::sleep(std::time::Duration::from_secs(u64::MAX));
    });
}

fn get_login_html() -> &'static str {
r#"
<!DOCTYPE html>
<html lang="ja">
<head>
    <meta charset="UTF-8">
    <title>Login - Phalaen</title>
    <style>
        body {
            font-family: system-ui, sans-serif;
            display: flex;
            justify-content: center;
            align-items: center;
            height: 100vh;
            margin: 0;
            background: #1a1a2e;
            color: #eee;
        }
        .login-container {
            text-align: center;
        }
        input {
            padding: 10px;
            font-size: 16px;
            border-radius: 4px;
            border: none;
            margin-bottom: 10px;
            width: 250px;
        }
        button {
            padding: 10px 20px;
            font-size: 16px;
            background: #8b6cf6;
            color: white;
            border: none;
            border-radius: 4px;
            cursor: pointer;
        }
        button:hover {
            background: #a78bfa;
        }
        .error {
            color: #f59e0b;
            margin-top: 10px;
        }
    </style>
</head>
<body>
    <div class="login-container">
        <h1>Phalaen</h1>
        <input type="password" id="password" placeholder="パスワードを入力">
        <br>
        <button onclick="login()">ログイン</button>
        <p class="error" id="error"></p>
    </div>
    <script>
        async function login() {
            const password = document.getElementById('password').value;
            const response = await fetch('/api/login', {
                method: 'POST',
                headers: {'Content-Type': 'application/json'},
                body: JSON.stringify({password})
            });
            const data = await response.json();

            if (data.success) {
                window.location.href = '/';
            } else {
                document.getElementById('error').textContent = data.message || 'ログインに失敗しました';
            }
        }

        document.getElementById('password').addEventListener('keypress', function(e) {
            if (e.key === 'Enter') login();
        });
    </script>
</body>
</html>"#
}
