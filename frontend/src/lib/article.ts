import DOMPurify from 'dompurify';
import { marked } from 'marked';
import type { Frame, LibraryDetail } from './api';

/** `[[F3: caption]]`, or `[[F3]]` in Articles written before captions. A caption may hold brackets, as in a[0]. */
const MARKER = /\[\[F(\d+)(?::[ \t]*([^\n]*?))?[ \t]*\]\](?!\])/g;
/** A marker still being streamed in, at the end of the text. */
const OPEN_MARKER = /\[\[(?:F(?:\d+(?::(?:(?!\]\])[^\n])*)?)?)?\]?$/;

const TIMESTAMP = /\[(?:(\d+):)?(\d{1,2}):(\d{2})\]/g;

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export interface InlineFrame extends Frame {
  /** What the Frame shows, as the Article says it; empty in Articles written before captions. */
  caption: string;
}

/** The Frames the Article shows inline, in reading order, each once. */
export function inlineFrames(markdown: string, frames: Frame[]): InlineFrame[] {
  const captions = new Map<number, string>();
  for (const [, n, caption = ''] of markdown.matchAll(MARKER)) {
    if (!captions.has(Number(n))) captions.set(Number(n), caption);
  }
  return [...captions].flatMap(([n, caption]) => frames.filter((f) => f.index === n).map((f) => ({ ...f, caption })));
}

/** The text alternative of a Frame's image. */
export const frameAlt = (frame: Frame, caption: string) =>
  `Frame ${frame.index} at ${clock(frame.time)}${caption && `: ${caption}`}`;

const escapeHtml = (text: string) => text.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

/** Article Markdown to safe HTML. `caret` adds the streaming caret after the last word. */
export function renderArticle(markdown: string, videoId: string, frames: Frame[], caret = false): string {
  // A marker still being streamed in ("[[F", "[[F1: The") is not shown as text.
  const source = markdown.replace(OPEN_MARKER, '').replace(MARKER, (_, n, caption = '') => {
    const frame = frames.find((f) => f.index === Number(n));
    if (!frame) return '';
    const src = `/api/library/${videoId}/frames/${frame.file}`;
    return (
      `\n\n<figure><button type="button" class="frame" data-frame="${frame.index}" aria-label="Open Frame ${frame.index} full size">` +
      `<img src="${src}" alt="${escapeHtml(frameAlt(frame, caption))}" loading="lazy"></button>` +
      `<figcaption><span class="mono">${clock(frame.time)}</span><span>${escapeHtml(caption) || `Frame ${frame.index}`}</span></figcaption></figure>\n\n`
    );
  });
  // ponytail: re-parses the whole Article per chunk; fine up to long Articles, diff render if it ever lags.
  // The caret follows the last word, not a new line.
  const html = marked.parse(caret ? `${source.trimEnd()}<span class="caret"></span>` : source, { async: false });
  return decorate(DOMPurify.sanitize(html), videoId);
}

/** After sanitizing: timestamps in text become YouTube links, h2/h3 get ids for the table of contents. */
function decorate(html: string, videoId: string): string {
  const doc = document.createElement('template');
  doc.innerHTML = html;
  const texts: Text[] = [];
  const walker = document.createTreeWalker(doc.content, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    if (!(n.parentElement?.closest('a, code, pre')) && /\[[\d:]+\]/.test(n.nodeValue ?? '')) texts.push(n as Text);
  }
  for (const text of texts) {
    const out = document.createDocumentFragment();
    let last = 0;
    const value = text.nodeValue ?? '';
    for (const m of value.matchAll(TIMESTAMP)) {
      const [, h = '0', min, sec] = m;
      const a = document.createElement('a');
      a.className = 'ts';
      a.href = `https://www.youtube.com/watch?v=${videoId}&t=${Number(h) * 3600 + Number(min) * 60 + Number(sec)}s`;
      a.target = '_blank';
      a.rel = 'noopener';
      a.textContent = m[0].slice(1, -1);
      out.append(value.slice(last, m.index), a);
      last = m.index + m[0].length;
    }
    out.append(value.slice(last));
    text.replaceWith(out);
  }
  doc.content.querySelectorAll('h2, h3').forEach((h, i) => (h.id = `section-${i + 1}`));
  return doc.innerHTML;
}

export interface TocEntry {
  id: string;
  title: string;
  sub: boolean;
  /** The heading's timestamp, as shown, if it has one. */
  at: string | null;
}

/** The sections of rendered Article HTML, for the table of contents. */
export function tocOf(html: string): TocEntry[] {
  const doc = document.createElement('template');
  doc.innerHTML = html;
  return [...doc.content.querySelectorAll('h2, h3')].map((h) => {
    const stamp = h.querySelector('.ts');
    stamp?.remove();
    return { id: h.id, title: (h.textContent ?? '').trim(), sub: h.tagName === 'H3', at: stamp?.textContent ?? null };
  });
}

const words = new Intl.Segmenter(undefined, { granularity: 'word' });

/** Word count of the Article text (Frame markers do not count) and the minutes to read it. */
export function readingStats(markdown: string) {
  const count = [...words.segment(markdown.replace(MARKER, ''))].filter((s) => s.isWordLike).length;
  return { words: count, minutes: Math.max(1, Math.round(count / 230)) };
}

/** The Article's `# Title` line apart from the rest, so the page can set the title and its facts above the text. */
export function splitTitle(markdown: string) {
  const m = markdown.match(/^\s*# (.+)\n?/);
  if (!m) return { title: '', titleHtml: '', body: markdown };
  const doc = document.createElement('template');
  doc.innerHTML = DOMPurify.sanitize(marked.parseInline(m[1].trim(), { async: false }));
  // `title` is for plain text places (breadcrumb, cards, file names), `titleHtml` for the heading.
  return { title: doc.content.textContent.trim(), titleHtml: doc.innerHTML, body: markdown.slice(m[0].length) };
}

/** Markdown inline syntax, Frame markers and timestamps removed, for one-line excerpts. */
const plain = (md: string) =>
  md
    .replace(MARKER, '')
    .replace(TIMESTAMP, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/[*_`>#]/g, '')
    .replace(/\s+/g, ' ')
    .replace(/ ([.,;:!?])/g, '$1')
    .trim();

/** The first paragraph of a section (`section-<n>`, as renderArticle numbers them), or of the Article. */
export function excerptOf(markdown: string, section = '') {
  const lines = markdown.split('\n');
  const headings = lines.flatMap((l, i) => (/^#{2,3} /.test(l) ? [i] : []));
  const n = Number(section.replace('section-', ''));
  const from = n > 0 && headings[n - 1] !== undefined ? headings[n - 1] + 1 : 0;
  const text = lines.slice(from).find((l) => l.trim() && !/^(#|\[\[F|!|\||-{3}|```)/.test(l.trim())) ?? '';
  const stamp = text.match(/\[((?:\d+:)?\d{1,2}:\d{2})\]/)?.[1] ?? null;
  // Which `##` part the section belongs to, counting from 1; 0 before the first.
  const part = lines.slice(0, from).filter((l) => l.startsWith('## ')).length;
  return { text: plain(text), stamp, part };
}

/** `Article title.md` for the download. */
export const markdownFilename = (markdown: string, videoId: string) =>
  `${splitTitle(markdown).title.replace(/[\\/:*?"<>|]+/g, '').trim() || videoId}.md`;

/** The Reading view props for an Article opened from the Library. */
export const entryReading = (entry: LibraryDetail) => ({
  videoId: entry.videoId,
  article: entry.article,
  frames: entry.frames,
  language: entry.language,
  visualsOnly: entry.visualsOnly,
  cutOff: entry.partial ? 'Writing stopped before the end.' : null,
});

/** A Video's length as m:ss, or h:mm:ss from an hour. */
export function duration(seconds: number) {
  const [h, m, sec] = [Math.floor(seconds / 3600), Math.floor((seconds % 3600) / 60), Math.floor(seconds % 60)];
  const pad = (n: number) => String(n).padStart(2, '0');
  return h ? `${h}:${pad(m)}:${pad(sec)}` : `${m}:${pad(sec)}`;
}

export { clock };
