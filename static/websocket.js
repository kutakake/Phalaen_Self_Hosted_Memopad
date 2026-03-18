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

function renderFileTree(entries) {
  const fileTreeEl = document.getElementById('file-tree');
  if (!fileTreeEl) return;
  
  fileTreeEl.innerHTML = '';
  entries.forEach(entry => {
    fileTreeEl.appendChild(createTreeItem(entry, 0));
  });
}

function createTreeItem(entry, depth = 0) {
  const wrapper = document.createElement('div');
  const item = document.createElement('div');
  item.className = 'tree-item';
  item.style.paddingLeft = `${12 + depth * 16}px`;
  item.dataset.path = entry.path;
  item.dataset.name = entry.name;
  item.dataset.isDir = entry.is_dir ? 'true' : 'false';

  if (entry.is_dir) {
    const toggle = document.createElement('span');
    toggle.className = 'tree-toggle';
    toggle.textContent = '▶';
    item.appendChild(toggle);

    const icon = document.createElement('span');
    icon.className = 'tree-icon';
    icon.textContent = '📁';
    item.appendChild(icon);

    const name = document.createElement('span');
    name.className = 'tree-name';
    name.textContent = entry.name;
    item.appendChild(name);

    const children = document.createElement('div');
    children.className = 'tree-children collapsed';

    if (entry.children) {
      entry.children.forEach(child => {
        children.appendChild(createTreeItem(child, depth + 1));
      });
    }

    item.addEventListener('click', (e) => {
      e.stopPropagation();
      const isOpen = !children.classList.contains('collapsed');
      if (isOpen) {
        children.classList.add('collapsed');
        toggle.classList.remove('open');
      } else {
        children.classList.remove('collapsed');
        toggle.classList.add('open');
      }
    });

    wrapper.appendChild(item);
    wrapper.appendChild(children);
  } else {
    const spacer = document.createElement('span');
    spacer.className = 'tree-toggle';
    spacer.textContent = '';
    item.appendChild(spacer);

    const icon = document.createElement('span');
    icon.className = 'tree-icon';
    icon.textContent = '- ';
    item.appendChild(icon);

    const name = document.createElement('span');
    name.className = 'tree-name';
    name.textContent = entry.name.replace(/\.[^/.]+$/, '');
    item.appendChild(name);

    wrapper.appendChild(item);
  }

  return wrapper;
}

export function sendFileUpdate(filePath, action, content) {
  if (ws && ws.readyState === WebSocket.OPEN) {
    const message = JSON.stringify({
      type: 'file_update',
      client_id: clientId,
      path: filePath,
      action: action,
      content: content
    });
    ws.send(message);
  }
}
