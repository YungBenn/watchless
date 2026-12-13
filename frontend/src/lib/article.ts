import DOMPurify from 'dompurify';
import { marked } from 'marked';
import type { Frame, LibraryDetail } from './api';

const MARKER = /\[\[F(\d+)\]\]/g;

const TIMESTAMP = /\[(?:(\d+):)?(\d{1,2}):(\d{2})\]/g;

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/** The Frames the Article shows inline, in reading order, each once. */
export function inlineFrames(markdown: string, frames: Frame[]): Frame[] {
  const order = [...new Set([...markdown.matchAll(MARKER)].map((m) => Number(m[1])))];
  return order.flatMap((n) => frames.filter((f) => f.index === n));
}

/** Article Markdown to safe HTML. `caret` adds the streaming caret after the last word. */
export function renderArticle(markdown: string, videoId: string, frames: Frame[], caret = false): string {
  // A marker still being streamed in ("[[F", "[[F1]") is not shown as text.
  const source = markdown.replace(/\[\[F?\d*\]?$/, '').replace(MARKER, (_, n) => {
    const frame = frames.find((f) => f.index === Number(n));
    if (!frame) return '';
    const src = `/api/library/${videoId}/frames/${frame.file}`;
    return (
      `\n\n<figure class="wl-figure"><button type="button" class="wl-figure__frame" data-frame="${frame.index}" aria-label="Open Frame ${frame.index} full size">` +
      `<img src="${src}" alt="Frame ${frame.index} at ${clock(frame.time)}" loading="lazy"></button>` +
      `<figcaption><span class="wl-figure__num">Frame ${frame.index}</span><span>${clock(frame.time)}</span></figcaption></figure>\n\n`
    );
  });
  // ponytail: re-parses the whole Article per chunk; fine up to long Articles, diff render if it ever lags.
  const html = marked.parse(source + (caret ? '<span class="wl-caret"></span>' : ''), { async: false });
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
      a.className = 'wl-ts';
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
}

/** The sections of rendered Article HTML, for the table of contents. */
export function tocOf(html: string): TocEntry[] {
  const doc = document.createElement('template');
  doc.innerHTML = html;
  doc.content.querySelectorAll('.wl-ts').forEach((a) => a.remove());
  return [...doc.content.querySelectorAll('h2, h3')].map((h) => ({
    id: h.id,
    title: (h.textContent ?? '').trim(),
    sub: h.tagName === 'H3',
  }));
}

const words = new Intl.Segmenter(undefined, { granularity: 'word' });

/** Word count of the Article text (Frame markers do not count) and the minutes to read it. */
export function readingStats(markdown: string) {
  const count = [...words.segment(markdown.replace(MARKER, ''))].filter((s) => s.isWordLike).length;
  return { words: count, minutes: Math.max(1, Math.round(count / 230)) };
}

/** `Article title.md` for the download. */
export const markdownFilename = (markdown: string, videoId: string) =>
  `${(markdown.match(/^# (.+)$/m)?.[1] ?? videoId).replace(/[\\/:*?"<>|]+/g, '').trim() || videoId}.md`;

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
