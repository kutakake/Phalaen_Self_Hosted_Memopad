let ws = null;
let clientId = null;

export function connect() {
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  const wsUrl = `${protocol}//${window.location.host}/ws`;
  
  ws = new WebSocket(wsUrl);
  
  ws.onopen = () => {
    console.log('WebSocket connected');
  };
  
  ws.onmessage = (event) => {
    try {
      const message = JSON.parse(event.data);
      handleMessage(message);
    } catch (e) {
      console.error('Failed to parse WebSocket message:', e);
    }
  };
  
  ws.onerror = (error) => {
    console.error('WebSocket error:', error);
  };
  
  ws.onclose = () => {
    console.log('WebSocket disconnected, reconnecting...');
    setTimeout(connect, 3000);
  };
}

function handleMessage(message) {
  if (message.type === 'connected') {
    clientId = message.client_id;
    console.log('Client ID:', clientId);
  } else if (message.type === 'file_change') {
    handleFileChange(message);
  }
}

async function handleFileChange(message) {
  console.log('File change event:', message);
  
  const { path: changedPath, action } = message;
  
  try {
    const response = await fetch('/api/files');
    if (!response.ok) {
      console.error('Failed to fetch files:', response.status);
      return;
    }
    const entries = await response.json();
    
    // Import modules dynamically to avoid circular dependency
    const fileTreeModule = await import('./fileTree.js');
    const fileOpsModule = await import('./fileOps.js');
    const stateModule = await import('./state.js');
    
    const fileTreeEl = document.getElementById('file-tree');
    if (fileTreeEl) {
      fileTreeModule.renderFileTree(entries);
    }
    
    // If the changed file is currently open, reload its content in the editor
    const currentFilePath = stateModule.state.currentFilePath;
    console.log('Changed path:', changedPath, 'Current path:', currentFilePath, 'Action:', action);
    if (currentFilePath && changedPath === currentFilePath && action === 'modified') {
      console.log('Reloading current file:', changedPath);
      await fileOpsModule.reloadCurrentFile();
    }
  } catch (error) {
    console.error('Error refreshing file tree:', error);
  }
}
