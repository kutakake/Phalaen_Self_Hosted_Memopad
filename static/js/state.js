// ===== Shared Mutable State =====
export const state = {
  currentProject: null,   // { name, path, entries }
  currentFilePath: null,
  lastKnownMtime: null,   // ms timestamp of file when last read/saved
  isUnsaved: false,
  autoSaveTimer: null,
  expandedFolders: new Set(),
  isCharCountVisible: false,
  contextTarget: null,    // { path, name, isDir }
};
