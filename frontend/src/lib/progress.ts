/** How far each Article has been read, kept in local storage so the start page can offer to continue. */
export interface ReadPosition {
  /** 0 to 1 through the Article. */
  pct: number;
  /** The id of the last section heading passed, '' before the first. */
  section: string;
  /** When it was last read, in ms. */
  at: number;
}

const KEY = 'wl-read';

const all = (): Record<string, ReadPosition> => {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '{}');
  } catch {
    return {};
  }
};

export const readPosition = (videoId: string): ReadPosition | undefined => all()[videoId];

export const readPositions = all;

export function saveReadPosition(videoId: string, pct: number, section: string) {
  const positions = all();
  positions[videoId] = { pct, section, at: Date.now() };
  localStorage.setItem(KEY, JSON.stringify(positions));
}

export function forgetReadPosition(videoId: string) {
  const positions = all();
  delete positions[videoId];
  localStorage.setItem(KEY, JSON.stringify(positions));
}
