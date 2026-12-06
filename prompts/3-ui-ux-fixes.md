Please fix these issues in the Watchless UI/UX canvas. Apply every fix to both the light and dark artboards, and to the 375 px mobile artboards where the same element appears. Don't change anything else: the layout, content and design system tokens are approved.

## 1. Article paragraph and heading spacing (highest priority)

In every artboard that shows article text (Article reading view, Article streaming following and scrolled up, Mobile reading, the "AI refused or failed mid-article" error card, and the lightbox and preferences backgrounds), paragraphs have no space between them and each H2/H3 touches the paragraph below it.

Cause: in `watchless.css`, the reset `.wl h1, .wl h2, .wl h3, .wl h4, .wl p, .wl ul, .wl ol, .wl figure, .wl blockquote { margin: 0; }` has higher specificity (0,1,1) than `.wl-prose > * + * { margin-top: 1.05em; }` (0,1,0), so the prose spacing never applies. The negative `margin-bottom` on `.wl-prose h2` then pulls the heading onto the next paragraph.

Fix: make the prose spacing match the design system's `components/bundle.css`: `.wl-prose > * { margin: 0; }` followed by `.wl-prose > * + * { margin-top: 1.05em; }`. Make sure these rules win over the `.wl` reset, for example by excluding `.wl-prose` descendants from the reset or by raising the prose rules' specificity. Check the result: 1.05em between paragraphs, the full space above H2 (1.6em), H3 and H4, and a clear but tight gap below each heading (about 0.55em).

## 2. "AI refused or failed mid-article" error card

- The partial article inside this card runs the full card width (about 150 characters per line). Cap the prose at `--layout-measure` (68ch), the same as the reading view.
- In the current artboard the bottom of the card fades out under the code block, and the Retry banner and button may be cut off. Make the whole state visible: the partial article ending mid-section, then the banner explaining what happened, with the Retry button. Increase the artboard height if needed.

## 3. Play icon over the video thumbnail

In the video header card (Processing, Streaming, Reading, mobile), the centered play icon covers the thumbnail's title art ("dari N▶l"). Make it smaller and place it in a corner (for example bottom-left, opposite the duration badge), or show it only on hover and focus. The thumbnail must stay readable.

## 4. Stray dot before "Open on YouTube"

In the video header ("Kelas Infra · 1:12:48 · Open on YouTube"), the `·` separator before the link sits too low and looks underlined, as if it were part of the link. Keep the separator outside the link, vertically centered like the other separators, and not underlined. Check the Processing and Reading headers in both themes.

## 5. Parallel step cards on the Processing screen

The Transcribe and Analyze screens cards are crowded:
- The Analyze screens detail ("Frame 268 of 437 · 23 screenshots kept: 14 slides, 6 code, 3 charts") wraps onto three lines.
- The elapsed time and time left ("1:47 · ~1 min left") sit in the middle of the card, between the text and the badge.
- The two "Running" badges are at different heights.

Fix: give each card a clear structure. Top row: icon, step name, status badge (right-aligned, at the same height in both cards). Below: the detail text, at most 2 lines (shorten it, for example "Frame 268 of 437 · 23 kept" with the breakdown "14 slides, 6 code, 3 charts" on its own line). Bottom row: the progress bar, with the percent, elapsed time and time left on the same row. Apply the same structure to the Download and Write article cards so all four steps line up. Check the mobile processing artboard too.

## 6. Content detail

On the Download step and in the offline error, "142 MB · 1080p" should be 720p (the app always downloads 720p). Adjust the file size to match a 720p video of 1:12:48, for example about 480 MB.

## When done

List each fix and the artboards it changed.
