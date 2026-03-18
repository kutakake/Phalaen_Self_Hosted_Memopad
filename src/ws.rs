use axum::{
    extract::State,
    response::IntoResponse,
};
use axum::extract::ws::{Message, WebSocket};
use serde_json::{json, Value};
use std::sync::{atomic::{AtomicU64, Ordering}, Arc};
use tokio::sync::broadcast;

pub static CLIENT_COUNTER: AtomicU64 = AtomicU64::new(1);

#[derive(Clone)]
pub struct WsState {
    pub tx: broadcast::Sender<Value>,
}

impl WsState {
    pub fn new() -> Self {
        let (tx, _) = broadcast::channel(100);
        Self { tx }
    }

    pub async fn broadcast(&self, message: Value) {
        let _ = self.tx.send(message);
    }
}

pub async fn handle_ws(
    State(state): State<crate::AppState>,
    ws: axum::extract::ws::WebSocketUpgrade,
) -> impl IntoResponse {
    ws.on_upgrade(move |socket| handle_connection(socket, state.ws_state))
}

async fn handle_connection(mut socket: WebSocket, ws_state: Arc<WsState>) {
    let client_id = CLIENT_COUNTER.fetch_add(1, Ordering::SeqCst);
    
    // Send welcome message with client ID
    let _ = socket.send(Message::Text(format!(
        r#"{{"type":"connected","client_id":{}}}"#,
        client_id
    ))).await;

    let mut rx = ws_state.tx.subscribe();

    loop {
        tokio::select! {
            // Receive messages from the server broadcast channel
            msg = rx.recv() => {
                if let Ok(msg) = msg {
                    if let Ok(text) = serde_json::to_string(&msg) {
                        if socket.send(Message::Text(text)).await.is_err() {
                            break;
                        }
                    }
                } else {
                    break;
                }
            }
            // Receive messages from the client
            msg = socket.recv() => {
                match msg {
                    Some(Ok(Message::Text(text))) => {
                        // Echo back to all clients
                        if let Ok(value) = serde_json::from_str::<Value>(&text) {
                            let _ = ws_state.tx.send(value);
                        }
                    }
                    Some(Ok(Message::Close(_))) => break,
                    Some(Err(_)) => break,
                    None => break,
                    Some(Ok(Message::Binary(_))) | Some(Ok(Message::Ping(_))) | Some(Ok(Message::Pong(_))) => {}
                }
            }
        }
    }
}

pub fn file_change_event(path: &str, action: &str) -> Value {
    json!({
        "type": "file_change",
        "path": path,
        "action": action,
        "timestamp": chrono::Utc::now().timestamp_millis()
    })
}
