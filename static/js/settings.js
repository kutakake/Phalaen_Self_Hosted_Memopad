// ===== Settings =====
import { applyAccentColor } from './theme.js';
import { editor, currentFileNameEl } from './dom.js';
import { state } from './state.js';

export const SETTINGS_KEY = 'lan-novel-settings';

export const settings = {
  editorFontSize: 15,
  accentColor: '#140032',
  textColor: '#e8e4f0',
  verticalWriting: false,
};

export function loadSettings() {
  try {
    const saved = localStorage.getItem(SETTINGS_KEY);
    if (saved) Object.assign(settings, JSON.parse(saved));
  } catch { }
}

export function saveSettings() {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
}

export function applySettings() {
  editor.style.fontSize = `${settings.editorFontSize}px`;
  currentFileNameEl.style.fontSize = `${settings.editorFontSize}px`;
  document.documentElement.style.setProperty('--text-primary', settings.textColor);
  applyAccentColor(settings.accentColor);
  applyVerticalWriting();
}

export function applyVerticalWriting() {
  if (settings.verticalWriting) {
    editor.style.setProperty('writing-mode', 'vertical-rl', 'important');
    editor.classList.add('vertical-mode');
  } else {
    editor.style.removeProperty('writing-mode');
    editor.classList.remove('vertical-mode');
  }
}
