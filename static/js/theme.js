// ===== Theme Color =====

export function hexToRgb(hex) {
  return {
    r: parseInt(hex.slice(1, 3), 16),
    g: parseInt(hex.slice(3, 5), 16),
    b: parseInt(hex.slice(5, 7), 16),
  };
}

export function rgbToHsl(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  let h = 0, s = 0;
  const l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r: h = ((g - b) / d + (g < b ? 6 : 0)) / 6; break;
      case g: h = ((b - r) / d + 2) / 6; break;
      case b: h = ((r - g) / d + 4) / 6; break;
    }
  }
  return { h: h * 360, s: s * 100, l: l * 100 };
}

export function hslToHex(h, s, l) {
  s /= 100; l /= 100;
  const k = n => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = n => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return '#' + [f(0), f(8), f(4)]
    .map(x => Math.round(x * 255).toString(16).padStart(2, '0'))
    .join('');
}

// Accept #rrggbb, #rgb, or rgb(r,g,b) — returns #rrggbb or null
export function parseColorInput(str) {
  str = str.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(str)) return str.toLowerCase();
  if (/^#[0-9a-fA-F]{3}$/.test(str)) {
    return '#' + str[1] + str[1] + str[2] + str[2] + str[3] + str[3];
  }
  const m = str.match(/^rgb\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)$/i);
  if (m) {
    return '#' + [m[1], m[2], m[3]]
      .map(n => Math.min(255, parseInt(n)).toString(16).padStart(2, '0'))
      .join('');
  }
  return null;
}

// 背景色の知覚輝度 (0–255) を返す
export function perceivedBrightness(hex) {
  const { r, g, b } = hexToRgb(hex);
  return (r * 299 + g * 587 + b * 114) / 1000;
}

function clamp(v, min, max) { return Math.min(Math.max(v, min), max); }

export function applyAccentColor(hex) {
  const { r, g, b } = hexToRgb(hex);
  const { h, s, l } = rgbToHsl(r, g, b);
  const root = document.documentElement;
  const hs = s > 5 ? s : 0;        // グレースケール時は色相なし
  const isDark = l < 50;

  // ── 背景：選んだ色を基準に明度をずらして派生 ──
  root.style.setProperty('--bg-primary',   hex);
  root.style.setProperty('--bg-secondary', hslToHex(h, hs, clamp(l + 5,  0, 95)));
  root.style.setProperty('--bg-editor',    hslToHex(h, hs, clamp(l - 3,  0, 98)));
  const bgSurface =                        hslToHex(h, hs, clamp(l - 6,  0, 98));
  root.style.setProperty('--bg-surface',   bgSurface);
  root.style.setProperty('--bg-hover',     hslToHex(h, hs, clamp(l + 3,  0, 95)));
  root.style.setProperty('--bg-sidebar',   hslToHex(h, hs, clamp(l - 2,  0, 98)) + '80');
  const bgActiveL = isDark ? clamp(l + 15, 0, 85) : clamp(l - 15, 5, 95);
  root.style.setProperty('--bg-active',    hslToHex(h, clamp(hs + 15, 0, 100), bgActiveL));

  // ── アクセント：背景と対比する明度の同系色 ──
  const accentL   = isDark ? clamp(l + 50, 55, 90) : clamp(l - 50, 8, 45);
  const accentS   = clamp(Math.max(hs, 60), 60, 100);
  const accentHex = hslToHex(h, accentS, accentL);
  const { r: ar, g: ag, b: ab } = hexToRgb(accentHex);
  root.style.setProperty('--accent',        accentHex);
  root.style.setProperty('--accent-hover',  hslToHex(h, accentS, clamp(accentL + 7, 0, 95)));
  root.style.setProperty('--accent-glow',   `rgba(${ar}, ${ag}, ${ab}, 0.2)`);
  root.style.setProperty('--accent-subtle', `rgba(${ar}, ${ag}, ${ab}, 0.08)`);
  root.style.setProperty('--border',        `rgba(${ar}, ${ag}, ${ab}, 0.2)`);
  root.style.setProperty('--border-hover',  `rgba(${ar}, ${ag}, ${ab}, 0.45)`);
  root.style.setProperty('--text-accent',   hslToHex(h, clamp(accentS - 10, 0, 100), clamp(accentL + 8, 0, 92)));

  // ── テキスト補助色：背景の明暗に合わせて可読性を確保 ──
  const textSecL = isDark ? clamp(l + 47, 40, 80) : clamp(l - 45, 20, 60);
  const textMutL = isDark ? clamp(l + 28, 25, 65) : clamp(l - 28, 20, 55);
  root.style.setProperty('--text-secondary', hslToHex(h, clamp(hs * 0.25, 0, 30), textSecL));
  root.style.setProperty('--text-muted',     hslToHex(h, clamp(hs * 0.18, 0, 22), textMutL));

  applySettingsModalTextColor(bgSurface);
}

// 設定モーダル内の文字色を背景輝度から自動計算してスコープ適用
export function applySettingsModalTextColor(bgHex) {
  const el = document.querySelector('.settings-modal-content');
  if (!el) return;
  const { h, s } = rgbToHsl(...Object.values(hexToRgb(bgHex)));
  const hs = s > 5 ? s : 0;
  const isDark = perceivedBrightness(bgHex) < 128;

  if (isDark) {
    el.style.setProperty('--text-primary', '#e8e8f4');
    el.style.setProperty('--text-secondary', hslToHex(h, hs > 0 ? 18 : 0, 64));
    el.style.setProperty('--text-muted', hslToHex(h, hs > 0 ? 13 : 0, 44));
    el.style.setProperty('--text-accent', hslToHex(h, hs > 0 ? Math.max(hs - 10, 20) : 0, 80));
  } else {
    el.style.setProperty('--text-primary', '#1a1a2e');
    el.style.setProperty('--text-secondary', '#3a3a58');
    el.style.setProperty('--text-muted', '#585878');
    el.style.setProperty('--text-accent', hslToHex(h, hs > 0 ? Math.min(hs, 80) : 30, 28));
  }
}
