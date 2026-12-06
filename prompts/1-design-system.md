Create a complete design system for **Watchless**, a local web app that turns any YouTube video into a complete, super detailed article, even when the video has no transcript. The user pastes a YouTube link; the app downloads the video, transcribes the audio, captures on-screen visuals, and an AI writes a long, structured article that streams in live. The point of the product is: you never have to watch the video, you read it instead.

## Personality

- **Very modern, cool, and a little impressive.** It should feel like a premium, current-generation tool (think the polish of Linear, Arc, Raycast, Vercel), not a generic dashboard or a template.
- **But reading comes first.** Users read long articles here, often 3,000 to 15,000 words. Nothing in the visual style may make reading harder. When "cool" and "readable" conflict, readable wins.
- Calm, focused, confident. Expressive in the chrome (header, input, progress, empty states), quiet and disciplined in the reading area.

## Hard requirements for readability

- Article body text: 18 to 20 px, line height 1.65 to 1.75, line length capped at about 68 to 75 characters.
- Body text contrast at least 7:1 (WCAG AAA) in both themes; all other text and UI at least 4.5:1 (WCAG AA). Never use low-contrast gray body text.
- No text over busy backgrounds, gradients, images, or glass effects. Effects like gradients, glow, blur, and grain are allowed only in decorative areas, never behind paragraphs.
- Clear heading hierarchy so a 10,000-word article is easy to scan: H1, H2, H3 must be distinct in size and weight, with generous space above headings.
- The design must support Indonesian and English (and other Latin-script languages) equally well, so pick fonts with full Latin coverage.

## Themes

- Light and dark themes, both first-class (dark is not just inverted light). The app follows the macOS setting.
- Dark theme: avoid pure black backgrounds and pure white text; use softened near-black surfaces and off-white text to reduce eye strain during long reading.
- Light theme: avoid stark pure white for the reading surface if a slightly warm or tinted paper tone reads better.

## What to deliver

1. **Color**
   - One signature accent color (or a tight accent pair) that gives the brand its character. Propose 2 to 3 directions with a short rationale, then pick one.
   - Neutral scale (around 11 steps) for surfaces, borders, and text, for both themes.
   - Semantic colors: success, warning, error, info.
   - Named roles, not just hex values: `bg`, `surface`, `surface-raised`, `border`, `text`, `text-muted`, `text-subtle`, `accent`, `accent-hover`, `accent-text`, `focus-ring`, `selection`, `link`, `code-bg`, etc.
   - A contrast table proving each text/background pair meets the requirements above.

2. **Typography**
   - A UI font (clean, modern sans) and a reading font for article body (a highly readable sans or serif; justify the choice for long-form reading), plus a monospace font for code and timestamps. All must be free web fonts.
   - Full type scale with size, line height, weight, and letter spacing for: display, H1, H2, H3, H4, body-reading, body-UI, small, caption, label, code.
   - Rules for article content: paragraphs, lists, blockquotes, inline code, code blocks, tables, links, emphasis.

3. **Spacing, layout, and shape**
   - Spacing scale (4 px base).
   - Layout grid and breakpoints. Desktop-first (used mainly on a MacBook), but must work down to a narrow window of about 375 px.
   - Corner radius scale, border widths, and elevation/shadow scale for both themes.

4. **Motion**
   - Durations and easing curves, plus guidelines: motion should feel smooth and alive (progress, streaming text, panel transitions) but never distract from reading.
   - A `prefers-reduced-motion` fallback for every animation.

5. **Iconography**
   - One free icon set (for example Lucide or Phosphor), size and stroke rules.

6. **Components** (with all states: default, hover, active, focus-visible, disabled, loading, error)
   - URL input with paste button and submit (the hero component of the app)
   - Buttons: primary, secondary, ghost, icon-only, destructive
   - Pipeline progress: a stepper for Download → Transcribe → Analyze screens → Write article, with per-step status (waiting, running, done, failed), elapsed time, and a progress bar
   - Library sidebar item: thumbnail, title, channel, duration, status badge
   - Video header card: thumbnail, title, channel, duration, detected language, word count, reading time
   - Article elements: clickable timestamp chip like `[12:34]` (opens YouTube at that moment), inline screenshot figure with caption and timestamp, table of contents, code block with copy button, callout
   - Badges/tags, tooltips, toasts, dialogs (confirm delete), dropdown menu, skeleton loaders, empty state, error state, a streaming text cursor
   - Theme toggle and keyboard-shortcut hint (`kbd`) style

7. **Tokens for implementation**
   - Export every token as CSS custom properties (`--color-*`, `--font-*`, `--text-*`, `--space-*`, `--radius-*`, `--shadow-*`, `--duration-*`, `--ease-*`), with light values on `:root` and dark values under `[data-theme="dark"]` and `@media (prefers-color-scheme: dark)`.
   - The app is built with Svelte 5 and plain CSS (no Tailwind, no UI kit), so tokens must work as plain CSS variables.

8. **A specimen page** showing the whole system in both themes, including a realistic sample of a long article (headings, paragraphs, lists, a timestamp chip, an inline screenshot, a code block, a table) so readability can be judged in context.
