export type Theme = 'system' | 'light' | 'dark';
export type FontSize = '18' | '19' | '20';

const read = <T extends string>(key: string, allowed: readonly T[], fallback: T): T => {
  const value = localStorage.getItem(key);
  return allowed.find((a) => a === value) ?? fallback;
};

/** Theme and reading font size, remembered in local storage. index.html applies the theme before first paint. */
class Prefs {
  theme = $state<Theme>(read('wl-theme', ['system', 'light', 'dark'], 'system'));
  size = $state<FontSize>(read('wl-size', ['18', '19', '20'], '19'));

  setTheme(theme: Theme) {
    this.theme = theme;
    localStorage.setItem('wl-theme', theme);
    if (theme === 'system') document.documentElement.removeAttribute('data-theme');
    else document.documentElement.dataset.theme = theme;
  }

  setSize(size: FontSize) {
    this.size = size;
    localStorage.setItem('wl-size', size);
  }
}

export const prefs = new Prefs();
