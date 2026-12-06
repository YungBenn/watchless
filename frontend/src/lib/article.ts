import DOMPurify from 'dompurify';
import { marked } from 'marked';
import type { Frame } from './api';

const MARKER = /\[\[F(\d+)\]\]/g;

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
  return DOMPurify.sanitize(html);
}

export { clock };
