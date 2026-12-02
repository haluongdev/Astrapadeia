import React, { useEffect, useState } from 'react';
import { Moon, Sun } from 'lucide-react';

export type ScholyxTheme = 'day' | 'night';
export const SCHOLYX_THEME_KEY = 'scholyx-ui-theme';

export function readStoredTheme(): ScholyxTheme {
  if (typeof window === 'undefined') {
    return 'day';
  }
  try {
    const stored = window.localStorage.getItem(SCHOLYX_THEME_KEY);
    if (stored === 'day' || stored === 'light') {
      return 'day';
    }
    if (stored === 'night' || stored === 'dark') {
      return 'night';
    }
  } catch {
    // Fallback safely if localStorage is blocked or unavailable
  }
  if (typeof document !== 'undefined') {
    const attr = document.documentElement.dataset.theme;
    if (attr === 'day') return 'day';
    if (attr === 'night') return 'night';
  }
  return 'day';
}

export function applyDocumentTheme(theme: ScholyxTheme): void {
  if (typeof document === 'undefined') return;
  document.documentElement.dataset.theme = theme;
  document.documentElement.style.colorScheme = theme === 'day' ? 'light' : 'dark';
}

export const ThemeToggle: React.FC = () => {
  const [theme, setTheme] = useState<ScholyxTheme>(() => readStoredTheme());

  useEffect(() => {
    applyDocumentTheme(theme);
    try {
      window.localStorage.setItem(SCHOLYX_THEME_KEY, theme);
    } catch {
      // Preference can still be changed in-memory if browser storage is disabled
    }
  }, [theme]);

  useEffect(() => {
    const handleStorage = (event: StorageEvent) => {
      if (event.key === SCHOLYX_THEME_KEY) {
        const next: ScholyxTheme = event.newValue === 'day' ? 'day' : 'night';
        setTheme(next);
        applyDocumentTheme(next);
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  const isDay = theme === 'day';

  return (
    <button
      type="button"
      onClick={() => setTheme(current => (current === 'day' ? 'night' : 'day'))}
      className="scholyx-theme-toggle inline-flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 bg-[#0e1329] p-2 text-slate-200 transition hover:border-indigo-500/40 hover:text-white interactive-bounce shrink-0"
      aria-label={isDay ? 'Chuyển sang giao diện tối' : 'Chuyển sang giao diện sáng'}
      title={isDay ? 'Đang ở chế độ Sáng — Nhấn để chuyển sang chế độ Tối' : 'Đang ở chế độ Tối — Nhấn để chuyển sang chế độ Sáng'}
      aria-pressed={isDay}
      data-testid="theme-toggle-button"
    >
      {isDay ? (
        <Moon className="w-4 h-4 text-indigo-700 transition-transform duration-200" aria-hidden="true" />
      ) : (
        <Sun className="w-4 h-4 text-amber-300 transition-transform duration-200" aria-hidden="true" />
      )}
    </button>
  );
};
