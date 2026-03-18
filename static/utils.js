// ===== Path / Filename Helpers =====

export function stripExtension(name) {
  const dotIndex = name.lastIndexOf('.');
  return dotIndex > 0 ? name.substring(0, dotIndex) : name;
}

export function getExtension(name) {
  const dotIndex = name.lastIndexOf('.');
  return dotIndex > 0 ? name.substring(dotIndex) : '';
}

export function getParentDir(path) {
  const lastSlash = Math.max(path.lastIndexOf('/'), path.lastIndexOf('\\'));
  if (lastSlash === -1) return '';
  return path.substring(0, lastSlash);
}

export function joinPaths(parent, child) {
  const hasBackslash = parent.includes('\\');
  const separator = hasBackslash ? '\\' : '/';
  if (parent.endsWith('/') || parent.endsWith('\\')) {
    return parent + child;
  }
  return parent + separator + child;
}

export function getFileName(path) {
  const lastSlash = Math.max(path.lastIndexOf('/'), path.lastIndexOf('\\'));
  if (lastSlash === -1) return path;
  return path.substring(lastSlash + 1);
}
