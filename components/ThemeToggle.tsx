'use client';
import { useEffect, useState } from 'react';
import { DarkModeSwitch } from 'react-toggle-dark-mode';
import { applyTheme, getPreferredTheme, getStoredTheme, initTheme, THEME_EVENT, type Theme } from '@/lib/theme';

// 深色模式掣（react-toggle-dark-mode 太陽／月亮 morph）。
// 減弱動態嗰陣：spring 調到極硬，近乎即刻轉，唔播 morph。
export default function ThemeToggle({ label }: { label?: string }) {
  const [theme, setTheme] = useState<Theme>('light');
  const [reducedMotion, setReducedMotion] = useState(false);
  useEffect(() => {
    setTheme(initTheme());
    try {
      setReducedMotion(window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    } catch {
      // 唔理
    }
    const onChange = (e: Event) => {
      const t = (e as CustomEvent<Theme>).detail;
      if (t === 'dark' || t === 'light') setTheme(t);
    };
    const onStorage = () => setTheme(getStoredTheme() ?? getPreferredTheme());
    window.addEventListener(THEME_EVENT, onChange);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(THEME_EVENT, onChange);
      window.removeEventListener('storage', onStorage);
    };
  }, []);
  const isDark = theme === 'dark';
  return (
    <DarkModeSwitch
      checked={isDark}
      onChange={(checked) => applyTheme(checked ? 'dark' : 'light')}
      size={26}
      sunColor="#D92B1F"
      moonColor="#F2EEE9"
      aria-label={label ?? (isDark ? '轉返淺色模式' : '轉深色模式')}
      animationProperties={
        reducedMotion ? { springConfig: { mass: 1, tension: 10000, friction: 100 } } : undefined
      }
    />
  );
}
