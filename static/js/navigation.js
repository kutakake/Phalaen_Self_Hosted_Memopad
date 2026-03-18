import { state } from './state.js';
import { topPage, editorPage, projectNameEl, editorPlaceholder, editor, editorHeader, currentFileNameEl } from './dom.js';
import * as wsClient from './websocket.js';
import { renderFileTree } from './fileTree.js';

export function showTopPage() {
  topPage.style.display = 'flex';
  editorPage.style.display = 'none';
  state.currentProject = null;
  state.currentFilePath = null;
  editor.innerHTML = '';
}

export async function showEditorPage() {
  try {
    const response = await fetch('/api/files');
    if (!response.ok) throw new Error('Failed to load files');
    
    const entries = await response.json();
    state.currentProject = { name: 'Phalaen', entries };
    
    topPage.style.display = 'none';
    editorPage.style.display = 'flex';
    projectNameEl.textContent = 'Phalaen';
    
    const fileTreeEl = document.getElementById('file-tree');
    renderFileTree(entries);
    
    showPlaceholder();
  } catch (err) {
    console.error('Failed to load files:', err);
  }
}

export function showPlaceholder() {
  editorPlaceholder.style.display = 'flex';
  editor.style.display = 'none';
  editorHeader.style.display = 'flex';
  currentFileNameEl.style.display = 'none';
  document.querySelector('.editor-header-actions').style.display = 'none';
  state.currentFilePath = null;
}

export function showEditor(fileName) {
  editorPlaceholder.style.display = 'none';
  editor.style.display = 'block';
  editorHeader.style.display = 'flex';
  currentFileNameEl.style.display = 'block';
  document.querySelector('.editor-header-actions').style.display = 'flex';
  currentFileNameEl.value = stripExtension(fileName);
  currentFileNameEl.dataset.originalName = fileName;
}

function stripExtension(filename) {
  const lastDot = filename.lastIndexOf('.');
  return lastDot > 0 ? filename.substring(0, lastDot) : filename;
}
