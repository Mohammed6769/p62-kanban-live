import { useState } from 'react';
import { nextTheme, resolveTheme, THEME_KEY, type Theme } from '../lib/theme.ts';
import { Icon } from './ui.tsx';

export function applyStoredTheme(): Theme {
  const theme = resolveTheme(localStorage.getItem(THEME_KEY), matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = theme;
  return theme;
}

export function ThemeToggle() {
  const [theme, setTheme] = useState<Theme>(() => (document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light'));
  const target = nextTheme(theme);
  function toggle() {
    localStorage.setItem(THEME_KEY, target);
    document.documentElement.dataset.theme = target;
    setTheme(target);
  }
  return (
    <button type="button" className="theme-toggle" onClick={toggle} aria-label={`Switch to ${target} theme`} title={`Switch to ${target} theme`}>
      <Icon name={target === 'dark' ? 'moon' : 'sun'} />
    </button>
  );
}
