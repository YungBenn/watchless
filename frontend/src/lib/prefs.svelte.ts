export type Theme = 'system' | 'light' | 'dark';
export type FontSize = '17' | '19' | '21';

const read = <T extends string>(key: string, allowed: readonly T[], fallback: T): T => {
  const value = localStorage.getItem(key);
  return allowed.find((a) => a === value) ?? fallback;
};

/** Theme and reading font size, remembered in local storage. index.html applies the theme before first paint. */
class Prefs {
  theme = $state<Theme>(read('wl-theme', ['system', 'light', 'dark'], 'system'));
  size = $state<FontSize>(read('wl-size', ['17', '19', '21'], '19'));

  /** The theme the page shows now: the OS setting until one is picked. */
  get dark() {
    return this.theme === 'dark' || (this.theme === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
  }

  /** Switches between light and dark; from then on the choice wins over the OS setting. */
  toggleTheme() {
    this.theme = this.dark ? 'light' : 'dark';
    localStorage.setItem('wl-theme', this.theme);
    document.documentElement.dataset.theme = this.theme;
  }

  setSize(size: FontSize) {
    this.size = size;
    localStorage.setItem('wl-size', size);
  }
}

export const prefs = new Prefs();
