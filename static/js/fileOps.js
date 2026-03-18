import { state } from './state.js';
import { editor, saveStatusEl, charCountEl, currentFileNameEl } from './dom.js';
import * as wsClient from './websocket.js';
import { loadAndRenderFileTree } from './fileTree.js';

export function getEditorContent() {
  const divs = editor.querySelectorAll(':scope > div');
  if (divs.length === 0) return editor.textContent;
  return Array.from(divs).map(div => div.textContent).join('\n');
}

function escapeHtml(text) {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function setEditorContent(content) {
  if (!content) {
    editor.innerHTML = '';
    return;
  }
  const lines = content.split('\n');
  editor.innerHTML = lines
    .map(line => `<div>${escapeHtml(line) || '<br>'}</div>`)
    .join('');
}

export async function openFile(filePath, fileName) {
  if (state.isUnsaved && state.currentFilePath) {
    await saveCurrentFile();
  }

  try {
    const response = await fetch(`/api/files/${encodeURIComponent(filePath)}`);
    if (!response.ok) throw new Error('Failed to load file');
    
    const data = await response.json();
    state.currentFilePath = filePath;
    setEditorContent(data.content);
    showEditor(fileName);
    if (state.isCharCountVisible) updateCharCount();
    setUnsaved(false);

    document.querySelectorAll('.tree-item').forEach(el => el.classList.remove('active'));
    const activeItem = document.querySelector(`.tree-item[data-path="${filePath}"]`);
    if (activeItem) activeItem.classList.add('active');
  } catch (err) {
    console.error('ファイルの読み込みに失敗:', err);
  }
}

export async function saveCurrentFile() {
  if (!state.currentFilePath) return;
  
  const content = getEditorContent();
  
  try {
    const response = await fetch(`/api/files/${encodeURIComponent(state.currentFilePath)}`, {
      method: 'PUT',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({content})
    });
    
    if (!response.ok) throw new Error('Failed to save file');
    
    setUnsaved(false);
    const saveStatusEl = document.getElementById('save-status');
    saveStatusEl.textContent = '保存済み';
    setTimeout(() => { saveStatusEl.textContent = ''; }, 2000);
    
    wsClient.sendFileUpdate(state.currentFilePath, 'update', content);
  } catch (err) {
    console.error('保存に失敗:', err);
    setSaveStatus('unsaved', '保存に失敗しました');
  }
}

export async function reloadCurrentFile() {
  if (!state.currentFilePath) return;
  
  try {
    const response = await fetch(`/api/files/${encodeURIComponent(state.currentFilePath)}`);
    if (!response.ok) throw new Error('Failed to load file');
    
    const data = await response.json();
    setEditorContent(data.content);
    updateCharCount();
    setUnsaved(false);
  } catch (err) {
    console.error('ファイルの再読み込みに失敗:', err);
  }
}

export function setUnsaved(value) {
  state.isUnsaved = value;
}

export function setSaveStatus(className, text) {
  saveStatusEl.className = 'save-status' + (className ? ` ${className}` : '');
  saveStatusEl.textContent = text || '';
}

export function updateCharCount() {
  const count = (getEditorContent() || '').length;
  charCountEl.textContent = `${count} 文字`;
}

export async function renameCurrentFile() {
  if (!state.currentFilePath) return;
  
  const displayName = currentFileNameEl.value.trim();
  const originalName = currentFileNameEl.dataset.originalName;
  const ext = getExtension(originalName);
  const newName = displayName + (ext || '');

  if (!displayName || newName === originalName) {
    currentFileNameEl.value = stripExtension(originalName);
    return;
  }

  const newPath = joinPaths(getParentDir(state.currentFilePath), newName);

  try {
    if (state.isUnsaved) {
      await saveCurrentFile();
    }
    
    const response = await fetch(`/api/files/${encodeURIComponent(state.currentFilePath)}`, {
      method: 'PATCH',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({path: newPath})
    });
    
    if (!response.ok) throw new Error('Failed to rename file');
    
    state.currentFilePath = newPath;
    currentFileNameEl.value = stripExtension(newName);
    currentFileNameEl.dataset.originalName = newName;
    await loadAndRenderFileTree();
  } catch (err) {
    console.error('ファイル名の変更に失敗:', err);
    alert(err.message || 'リネームに失敗しました');
    currentFileNameEl.value = stripExtension(originalName);
  }
}

export function stripExtension(filename) {
  const lastDot = filename.lastIndexOf('.');
  return lastDot > 0 ? filename.substring(0, lastDot) : filename;
}

export function getExtension(filename) {
  const lastDot = filename.lastIndexOf('.');
  return lastDot > 0 ? filename.substring(lastDot) : '';
}

export function getParentDir(path) {
  const lastSlash = path.lastIndexOf('/');
  return lastSlash > 0 ? path.substring(0, lastSlash) : '';
}

export function joinPaths(parent, child) {
  if (parent.endsWith('/')) parent = parent.slice(0, -1);
  return parent + '/' + child;
}
