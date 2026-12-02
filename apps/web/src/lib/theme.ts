export type Theme = 'light' | 'dark';

export const THEME_KEY = 'p62.theme';

export const resolveTheme = (stored: string | null, prefersDark: boolean): Theme =>
  stored === 'light' || stored === 'dark' ? stored : prefersDark ? 'dark' : 'light';

export const nextTheme = (theme: Theme): Theme => (theme === 'dark' ? 'light' : 'dark');
