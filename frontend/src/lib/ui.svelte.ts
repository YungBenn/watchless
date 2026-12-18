import { library } from './library.svelte';

/** Which page shows, and the overlays any page can open. */
class Ui {
  /** home: the start page. job: the current Job's progress. entry: the Library entry in `library.opened`. */
  view = $state<'home' | 'job' | 'entry'>('home');
  palette = $state(false);
  rail = $state(false);
  shortcuts = $state(false);

  /** Back to the start page. The link field isn't focused: that would swallow the one-key shortcuts and
   * open a phone's keyboard, and Cmd+V fills it from anywhere. */
  home() {
    this.view = 'home';
    this.palette = this.rail = false;
  }

  /** To the start page to enter a new link, with the link field focused. */
  newVideo() {
    this.home();
    requestAnimationFrame(() => document.getElementById('url-input')?.focus());
  }

  /** Opens a Library entry: its Article, or the Job when it is the Video being processed. */
  async open(videoId: string) {
    this.palette = this.rail = false;
    if (library.entries.find((e) => e.videoId === videoId)?.active) return void (this.view = 'job');
    await library.open(videoId);
    this.view = 'entry';
  }
}

export const ui = new Ui();
