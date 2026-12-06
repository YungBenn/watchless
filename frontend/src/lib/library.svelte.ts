import { deleteEntry, getEntry, getLibrary, type LibraryDetail, type LibraryEntry } from './api';

/** The Library list, its search, and the entry open in the main view (none = the submit page). */
class LibraryStore {
  entries = $state<LibraryEntry[]>([]);
  q = $state('');
  opened = $state<LibraryDetail | null>(null);
  #latest = 0;

  async load() {
    const ticket = ++this.#latest;
    const entries = await getLibrary(this.q.trim());
    if (ticket === this.#latest) this.entries = entries;
  }

  async open(videoId: string) {
    this.opened = await getEntry(videoId);
  }

  close() {
    this.opened = null;
  }

  async remove(videoId: string) {
    await deleteEntry(videoId);
    if (this.opened?.videoId === videoId) this.opened = null;
    await this.load();
  }
}

export const library = new LibraryStore();
