// 深色模式：單一來源。localStorage 記住用家選擇；第一次嚟跟系統（prefers-color-scheme）。
// 狀態寫喺 <html data-theme>，CSS 變數喺 app/globals.css 跟住轉。
// 唔同位嘅掣（頂部導航、我的）要同步：改嗰陣派 'themechange' event，各自 listen。
export type Theme = 'light' | 'dark';

const KEY = 'theme';
export const THEME_EVENT = 'themechange';

export function getStoredTheme(): Theme | null {
  try {
    const v = window.localStorage.getItem(KEY);
    return v === 'dark' || v === 'light' ? v : null;
  } catch {
    return null;
  }
}

export function getPreferredTheme(): Theme {
  try {
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

export function applyTheme(t: Theme) {
  document.documentElement.dataset.theme = t;
  try {
    window.localStorage.setItem(KEY, t);
  } catch {
    // 唔理
  }
  window.dispatchEvent(new CustomEvent<Theme>(THEME_EVENT, { detail: t }));
}

export function initTheme(): Theme {
  const t = getStoredTheme() ?? getPreferredTheme();
  document.documentElement.dataset.theme = t;
  return t;
}
