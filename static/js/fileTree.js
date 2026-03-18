// ===== File Tree Rendering =====
import { state } from './state.js';
import { stripExtension } from './utils.js';
import { fileTreeEl } from './dom.js';
import { openFile } from './fileOps.js';

export async function loadAndRenderFileTree() {
  try {
    const response = await fetch('/api/files');
    if (!response.ok) {
      console.error('Failed to fetch files:', response.status);
      return;
    }
    const entries = await response.json();
    renderFileTree(entries);
  } catch (error) {
    console.error('Error loading file tree:', error);
  }
}

export function renderFileTree(entries) {
  fileTreeEl.innerHTML = '';
  entries.forEach(entry => {
    fileTreeEl.appendChild(createTreeItem(entry, 0));
  });
}

export function createTreeItem(entry, depth = 0) {
  const wrapper = document.createElement('div');

  const item = document.createElement('div');
  item.className = 'tree-item';
  item.style.paddingLeft = `${12 + depth * 16}px`;
  item.dataset.path = entry.path;
  item.dataset.name = entry.name;
  item.dataset.isDir = entry.is_dir ? 'true' : 'false';

  if (entry.is_dir) {
    // Toggle arrow
    const toggle = document.createElement('span');
    toggle.className = 'tree-toggle';
    toggle.textContent = '▶';
    item.appendChild(toggle);

    // Folder icon
    const icon = document.createElement('span');
    icon.className = 'tree-icon';
    icon.textContent = '📁';
    item.appendChild(icon);

    // Name
    const name = document.createElement('span');
    name.className = 'tree-name';
    name.textContent = entry.name;
    item.appendChild(name);

    // Children container
    const children = document.createElement('div');
    const isExpanded = state.expandedFolders.has(entry.path);

    if (isExpanded) {
      children.className = 'tree-children';
      toggle.classList.add('open');
    } else {
      children.className = 'tree-children collapsed';
    }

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
        state.expandedFolders.delete(entry.path);
      } else {
        children.classList.remove('collapsed');
        toggle.classList.add('open');
        state.expandedFolders.add(entry.path);
      }
    });

    wrapper.appendChild(item);
    wrapper.appendChild(children);
  } else {
    // Spacer for alignment with folders
    const spacer = document.createElement('span');
    spacer.className = 'tree-toggle';
    spacer.textContent = '';
    item.appendChild(spacer);

    // File icon
    const icon = document.createElement('span');
    icon.className = 'tree-icon';
    icon.textContent = '- ';
    item.appendChild(icon);

    // Name
    const name = document.createElement('span');
    name.className = 'tree-name';
    name.textContent = stripExtension(entry.name);
    item.appendChild(name);

    item.addEventListener('click', (e) => {
      e.stopPropagation();
      openFile(entry.path, entry.name);
    });

    wrapper.appendChild(item);
  }

  return wrapper;
}
