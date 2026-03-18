import { loadSettings, applySettings } from './settings.js';
import { initEventListeners } from './events.js';
import { showEditorPage } from './navigation.js';
import * as wsClient from './websocket.js';

function initResizeHandle() {
  const handle = document.getElementById('resize-handle');
  const sidebar = document.getElementById('sidebar');
  let isResizing = false;

  handle.addEventListener('mousedown', (e) => {
    isResizing = true;
    handle.classList.add('active');
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';
    e.preventDefault();
  });

  document.addEventListener('mousemove', (e) => {
    if (!isResizing) return;
    const newWidth = Math.min(Math.max(e.clientX, 200), 500);
    sidebar.style.width = `${newWidth}px`;
  });

  document.addEventListener('mouseup', () => {
    if (isResizing) {
      isResizing = false;
      handle.classList.remove('active');
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
    }
  });
}

window.addEventListener('DOMContentLoaded', () => {
  loadSettings();
  applySettings();
  
  initEventListeners();
  initResizeHandle();
  
  wsClient.connect();
  
  showEditorPage();
});
