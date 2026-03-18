import { state } from './state.js';
import * as fileOps from './fileOps.js';
import * as wsClient from './websocket.js';
import { showModal, showConfirmDialog } from './modals.js';
import { showPlaceholder } from './navigation.js';

export function showContextMenu(x, y, hasTarget) {
  const menu = document.getElementById('context-menu');

  menu.querySelector('[data-action="rename"]').style.display = hasTarget ? '' : 'none';
  menu.querySelector('[data-action="delete"]').style.display = hasTarget ? '' : 'none';
  menu.querySelector('.context-menu-divider').style.display = hasTarget ? '' : 'none';

  menu.style.display = 'block';

  const menuRect = menu.getBoundingClientRect();
  const maxX = window.innerWidth - menuRect.width - 4;
  const maxY = window.innerHeight - menuRect.height - 4;
  menu.style.left = `${Math.min(x, maxX)}px`;
  menu.style.top = `${Math.min(y, maxY)}px`;
}

export function hideContextMenu() {
  document.getElementById('context-menu').style.display = 'none';
  state.contextTarget = null;
}

export async function handleContextAction(action) {
  const target = state.contextTarget;
  hideContextMenu();

  const getTargetDir = () => {
    if (!target) return '';
    return target.isDir ? target.path : getParentDir(target.path);
  };

  switch (action) {
    case 'new-file': {
      let fileName = await showModal('ファイル名を入力', '新規ファイル.txt');
      if (fileName === null) return;
      if (!fileName) fileName = '新規ファイル.txt';
      if (!fileName.includes('.')) fileName += '.txt';
      
      const targetDir = getTargetDir();
      const requestedPath = targetDir ? `${targetDir}/${fileName}` : fileName;
      
      try {
        const response = await fetch('/api/files', {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({path: requestedPath, content: ''})
        });
        
        if (!response.ok) throw new Error('Failed to create file');
        
        await wsClient.refreshFileTree();
      } catch (err) {
        console.error('ファイル作成に失敗:', err);
        alert(err.message || 'ファイル作成に失敗しました');
      }
      break;
    }
    case 'new-folder': {
      let dirName = await showModal('フォルダ名を入力', '新規フォルダ');
      if (dirName === null) return;
      if (!dirName) dirName = '新規フォルダ';
      
      const targetDir = getTargetDir();
      const dirPath = targetDir ? `${targetDir}/${dirName}/` : `${dirName}/`;
      
      try {
        const response = await fetch('/api/files', {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({path: dirPath, content: null})
        });
        
        if (!response.ok) throw new Error('Failed to create directory');
        
        await wsClient.refreshFileTree();
      } catch (err) {
        console.error('フォルダ作成に失敗:', err);
        alert(err.message || 'フォルダ作成に失敗しました');
      }
      break;
    }
    case 'rename': {
      if (!target) return;
      const ext = target.isDir ? '' : getExtension(target.name);
      const baseName = target.isDir ? target.name : fileOps.stripExtension(target.name);
      const newBaseName = await showModal('新しい名前を入力', baseName, baseName);
      if (!newBaseName || newBaseName === baseName) return;
      
      const newName = newBaseName + ext;
      const parentDir = getParentDir(target.path);
      const newPath = parentDir ? `${parentDir}/${newName}` : newName;
      
      try {
        if (state.isUnsaved && state.currentFilePath === target.path) {
          await fileOps.saveCurrentFile();
        }
        
        const response = await fetch(`/api/files/${encodeURIComponent(target.path)}`, {
          method: 'PATCH',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({path: newPath})
        });
        
        if (!response.ok) throw new Error('Failed to rename');
        
        if (state.currentFilePath === target.path) {
          state.currentFilePath = newPath;
          const currentFileNameEl = document.getElementById('current-file-name');
          currentFileNameEl.value = fileOps.stripExtension(newName);
          currentFileNameEl.dataset.originalName = newName;
        }
        
        await wsClient.refreshFileTree();
      } catch (err) {
        console.error('リネームに失敗:', err);
        alert(err.message || 'リネームに失敗しました');
      }
      break;
    }
    case 'delete': {
      if (!target) return;
      const typeLabel = target.isDir ? 'フォルダ' : 'ファイル';
      const confirmed = await showConfirmDialog(
        `${typeLabel}の削除`,
        `「${target.name}」を削除しますか？`
      );
      if (!confirmed) return;
      
      try {
        const response = await fetch(`/api/files/${encodeURIComponent(target.path)}`, {
          method: 'DELETE'
        });
        
        if (!response.ok) throw new Error('Failed to delete');
        
        if (state.currentFilePath && (
          state.currentFilePath === target.path ||
          state.currentFilePath.startsWith(target.path + '/')
        )) {
          showPlaceholder();
        }
        
        await wsClient.refreshFileTree();
      } catch (err) {
        console.error('削除に失敗:', err);
        alert(err.message || '削除に失敗しました');
      }
      break;
    }
  }
}

function getExtension(filename) {
  const lastDot = filename.lastIndexOf('.');
  return lastDot > 0 ? filename.substring(lastDot) : '';
}

function getParentDir(path) {
  const lastSlash = path.lastIndexOf('/');
  return lastSlash > 0 ? path.substring(0, lastSlash) : '';
}
