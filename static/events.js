// ===== Event Listeners =====
import { state } from '/state.js';
import { settings, saveSettings, applyVerticalWriting, applySettings } from '/settings.js';
import { parseColorInput, applyAccentColor } from '/theme.js';
import {
  fileTreeEl, btnToggleCharCount, btnToggleVerticalSidebar, btnSettings,
  settingsModal, settingFontSizeEl, settingFontSizeValueEl,
  settingThemeColorEl, settingThemeRgbEl, settingTextColorEl, settingTextRgbEl,
  currentFileNameEl,
} from '/dom.js';
import { showModal } from '/modals.js';
import { showEditorPage, showTopPage } from '/navigation.js';
import { showContextMenu, hideContextMenu, handleContextAction } from '/contextMenu.js';
import { openFile, saveCurrentFile, updateCharCount, renameCurrentFile, refreshFileTree, setUnsaved, reloadCurrentFile } from '/fileOps.js';
import { joinPaths, getFileName, stripExtension } from '/utils.js';

export function initEventListeners() {
  initContextMenu();
  initProjectButtons();
  initEditorEvents();
  initSettingsEvents();
  initSidebarEvents();
  initFilenameEditing();
}

function initContextMenu() {
  fileTreeEl.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    const treeItem = e.target.closest('.tree-item');
    if (treeItem) {
      state.contextTarget = {
        path: treeItem.dataset.path,
        name: treeItem.dataset.name,
        isDir: treeItem.dataset.isDir === 'true',
      };
    } else {
      state.contextTarget = null;
    }
    showContextMenu(e.clientX, e.clientY, !!treeItem);
  });

  document.getElementById('context-menu').addEventListener('click', (e) => {
    const item = e.target.closest('.context-menu-item');
    if (item) handleContextAction(item.dataset.action);
  });

  document.addEventListener('click', (e) => {
    if (!e.target.closest('#context-menu')) hideContextMenu();
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') hideContextMenu();
  });
}

function initProjectButtons() {
  const btnCreate = document.getElementById('btn-create-folder');
  const btnOpen = document.getElementById('btn-open-folder');

  // For now, these buttons are disabled in web version
  // They would need backend support for project management
  btnCreate.style.display = 'none';
  btnOpen.style.display = 'none';
}

function initEditorEvents() {
  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 's') {
      e.preventDefault();
      saveCurrentFile();
    }
  });

  const handleEditorInput = () => {
    if (state.isCharCountVisible) updateCharCount();
    setUnsaved(true);
    clearTimeout(state.autoSaveTimer);
    state.autoSaveTimer = setTimeout(() => {
      if (state.isUnsaved && state.currentFilePath) {
        saveCurrentFile();
      }
    }, 3000);
  };

  document.getElementById('editor').addEventListener('input', handleEditorInput);
}

function initSettingsEvents() {
  btnToggleCharCount.addEventListener('click', () => {
    state.isCharCountVisible = !state.isCharCountVisible;
    const charCountEl = document.getElementById('char-count');
    charCountEl.style.display = state.isCharCountVisible ? 'block' : 'none';
    if (state.isCharCountVisible) {
      btnToggleCharCount.classList.add('active');
      updateCharCount();
    } else {
      btnToggleCharCount.classList.remove('active');
    }
  });

  btnToggleVerticalSidebar.addEventListener('click', () => {
    settings.verticalWriting = !settings.verticalWriting;
    btnToggleVerticalSidebar.classList.toggle('active', settings.verticalWriting);
    applyVerticalWriting();
    saveSettings();
  });

  btnSettings.addEventListener('click', () => {
    settingFontSizeEl.value = settings.editorFontSize;
    settingFontSizeValueEl.textContent = `${settings.editorFontSize}px`;
    settingThemeColorEl.value = settings.accentColor;
    settingThemeRgbEl.value = settings.accentColor;
    settingThemeRgbEl.classList.remove('invalid');
    settingTextColorEl.value = settings.textColor;
    settingTextRgbEl.value = settings.textColor;
    settingTextRgbEl.classList.remove('invalid');
    settingsModal.style.display = 'flex';
  });

  initColorPickers();
  initFontSizeSlider();
  initSettingsClose();
}

function initColorPickers() {
  settingThemeColorEl.addEventListener('input', () => {
    const hex = settingThemeColorEl.value;
    settingThemeRgbEl.value = hex;
    settingThemeRgbEl.classList.remove('invalid');
    settings.accentColor = hex;
    applyAccentColor(hex);
    saveSettings();
  });

  const applyThemeColorText = () => {
    const hex = parseColorInput(settingThemeRgbEl.value);
    if (hex) {
      settingThemeRgbEl.value = hex;
      settingThemeRgbEl.classList.remove('invalid');
      settingThemeColorEl.value = hex;
      settings.accentColor = hex;
      applyAccentColor(hex);
      saveSettings();
    } else {
      settingThemeRgbEl.classList.add('invalid');
    }
  };

  settingThemeRgbEl.addEventListener('blur', applyThemeColorText);
  settingThemeRgbEl.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); applyThemeColorText(); }
    if (e.key === 'Escape') {
      settingThemeRgbEl.value = settings.accentColor;
      settingThemeRgbEl.classList.remove('invalid');
      settingThemeRgbEl.blur();
    }
  });

  settingTextColorEl.addEventListener('input', () => {
    const hex = settingTextColorEl.value;
    settingTextRgbEl.value = hex;
    settingTextRgbEl.classList.remove('invalid');
    settings.textColor = hex;
    applySettings();
    saveSettings();
  });

  const applyTextColorRgb = () => {
    const hex = parseColorInput(settingTextRgbEl.value);
    if (hex) {
      settingTextRgbEl.value = hex;
      settingTextRgbEl.classList.remove('invalid');
      settingTextColorEl.value = hex;
      settings.textColor = hex;
      applySettings();
      saveSettings();
    } else {
      settingTextRgbEl.classList.add('invalid');
    }
  };

  settingTextRgbEl.addEventListener('blur', applyTextColorRgb);
  settingTextRgbEl.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); applyTextColorRgb(); }
    if (e.key === 'Escape') {
      settingTextRgbEl.value = settings.textColor;
      settingTextRgbEl.classList.remove('invalid');
      settingTextRgbEl.blur();
    }
  });
}

function initFontSizeSlider() {
  settingFontSizeEl.addEventListener('input', () => {
    const size = parseInt(settingFontSizeEl.value);
    settingFontSizeValueEl.textContent = `${size}px`;
    settings.editorFontSize = size;
    applySettings();
    saveSettings();
  });
}

function initSettingsClose() {
  document.getElementById('settings-close').addEventListener('click', () => {
    settingsModal.style.display = 'none';
  });

  settingsModal.addEventListener('click', (e) => {
    if (e.target === settingsModal) settingsModal.style.display = 'none';
  });
}

function initSidebarEvents() {
  document.getElementById('btn-new-file').addEventListener('click', async () => {
    let fileName = await showModal('ファイル名を入力', '新規ファイル.txt');
    if (fileName === null) return;
    if (!fileName) fileName = '新規ファイル.txt';
    if (!fileName.includes('.')) fileName += '.txt';
    const requestedPath = fileName;  // Simplified for web version
    try {
      const response = await fetch('/api/files', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({path: requestedPath, content: ''})
      });
      
      if (!response.ok) throw new Error('Failed to create file');
      
      await refreshFileTree();
      await openFile(requestedPath, fileName);
    } catch (err) {
      console.error('ファイル作成に失敗:', err);
      alert(err.message || 'ファイル作成に失敗しました');
    }
  });

  document.getElementById('btn-new-dir').addEventListener('click', async () => {
    let dirName = await showModal('フォルダ名を入力', '新規フォルダ');
    if (dirName === null) return;
    if (!dirName) dirName = '新規フォルダ';
    const dirPath = dirName + '/';  // Simplified for web version
    try {
      const response = await fetch('/api/files', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({path: dirPath, content: null})
      });
      
      if (!response.ok) throw new Error('Failed to create directory');
      
      await refreshFileTree();
    } catch (err) {
      console.error('フォルダ作成に失敗:', err);
      alert(err.message || 'フォルダ作成に失敗しました');
    }
  });

  document.getElementById('btn-toggle-sidebar').addEventListener('click', () => {
    const sidebar = document.getElementById('sidebar');
    const resizeHandle = document.getElementById('resize-handle');
    sidebar.classList.toggle('collapsed');
    resizeHandle.classList.toggle('collapsed');
  });
}

function initFilenameEditing() {
  currentFileNameEl.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      currentFileNameEl.blur();
    }
    if (e.key === 'Escape') {
      currentFileNameEl.value = stripExtension(currentFileNameEl.dataset.originalName);
      currentFileNameEl.blur();
    }
  });

  currentFileNameEl.addEventListener('blur', () => {
    renameCurrentFile();
  });
}

function withLoadingState(buttons, callback) {
  return new Promise((resolve) => {
    buttons.forEach(btn => btn.disabled = true);
    callback().finally(() => {
      buttons.forEach(btn => btn.disabled = false);
      resolve();
    }).catch(err => {
      console.error(err);
      buttons.forEach(btn => btn.disabled = false);
    });
  });
}