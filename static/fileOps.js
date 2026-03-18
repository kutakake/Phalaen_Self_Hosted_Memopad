// ===== File Operations =====
import { state } from '/state.js';
import { editor, saveStatusEl, charCountEl, currentFileNameEl } from '/dom.js';
import { stripExtension, getExtension, getParentDir, joinPaths } from '/utils.js';
import { renderFileTree } from '/fileTree.js';
import { showEditor } from '/navigation.js';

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
    document.querySelectorAll('.tree-item').forEach(el => {
      if (el.dataset.path === filePath) el.classList.add('active');
    });
  } catch (err) {
    console.error('ファイルの読み込みに失敗:', err);
  }
}

export async function saveCurrentFile() {
  if (!state.currentFilePath) return;
  try {
    const content = getEditorContent();
    
    const response = await fetch(`/api/files/${encodeURIComponent(state.currentFilePath)}`, {
      method: 'PUT',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({content})
    });
    
    if (!response.ok) throw new Error('Failed to save file');
    
    setUnsaved(false);
    setSaveStatus('saved', '保存済み');
    setTimeout(() => setSaveStatus(''), 2000);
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
    if (state.isCharCountVisible) updateCharCount();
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
  const newName = displayName + ext;

  if (!displayName || newName === originalName) {
    currentFileNameEl.value = stripExtension(originalName);
    return;
  }

  const parentDir = getParentDir(state.currentFilePath);
  const newPath = joinPaths(parentDir, newName);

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
    await refreshFileTree();
  } catch (err) {
    console.error('ファイル名の変更に失敗:', err);
    alert(err);
    currentFileNameEl.value = stripExtension(originalName);
  }
}

export async function refreshFileTree() {
  try {
    const response = await fetch('/api/files');
    if (!response.ok) throw new Error('Failed to load files');
    
    const entries = await response.json();
    state.currentProject.entries = entries;
    renderFileTree(entries);
  } catch (err) {
    console.error('ファイルツリーの更新に失敗:', err);
  }
}

