import DOMPurify from 'dompurify';
import { marked } from 'marked';

/** Article Markdown to safe HTML. `caret` adds the streaming caret after the last word. */
export function renderArticle(markdown: string, caret = false): string {
  // ponytail: re-parses the whole Article per chunk; fine up to long Articles, diff render if it ever lags.
  const html = marked.parse(markdown + (caret ? '<span class="wl-caret"></span>' : ''), { async: false });
  return DOMPurify.sanitize(html);
}
