import { deleteEntry, getEntry, getLibrary, type LibraryDetail, type LibraryEntry } from './api';
import { forgetReadPosition } from './progress';

/** Whether an entry's title or channel contains the search text, case ignored. */
export const matches = (entry: LibraryEntry, q: string) =>
  `${entry.title}\n${entry.channel}`.toLowerCase().includes(q.trim().toLowerCase());

/** The Library list, and the entry open in the reading view. */
class LibraryStore {
  entries = $state<LibraryEntry[]>([]);
  opened = $state<LibraryDetail | null>(null);
  /** False until the list first arrives, so an empty Library isn't shown before it is known. */
  loaded = $state(false);
  #latest = 0;

  async load() {
    const ticket = ++this.#latest;
    const entries = await getLibrary('');
    if (ticket !== this.#latest) return;
    this.entries = entries;
    this.loaded = true;
  }

  async open(videoId: string) {
    this.opened = await getEntry(videoId);
  }

  async remove(videoId: string) {
    await deleteEntry(videoId);
    forgetReadPosition(videoId);
    if (this.opened?.videoId === videoId) this.opened = null;
    await this.load();
  }
}

export const library = new LibraryStore();
