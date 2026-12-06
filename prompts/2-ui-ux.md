Using the Watchless design system we just created, design the complete UI and UX for the **Watchless** web app. Use only the tokens and components from that design system; extend it if a new component is needed, and show the addition.

## The product

Watchless is a local web app (runs on the user's Mac at `localhost`, single user, no accounts or login). The user pastes a YouTube link and gets a complete, super detailed article about the video, even when the video has no transcript. Behind the scenes it:

1. downloads the video (10 to 30 seconds),
2. transcribes the audio with Whisper and, in parallel, captures screenshots when the scene changes (3 to 6 minutes for a 1-hour video),
3. sends everything to an AI that writes the article, which streams in token by token (2 to 4 minutes).

The article is written in the same language as the video (often Indonesian or English). It follows the video's chapters, contains clickable timestamps like `[12:34]` that open YouTube at that moment, and includes inline screenshots of important slides, code, or charts. Every processed video is saved in a library.

## UX principles

- **Reading is the main job.** The article view must be the most comfortable reading experience possible: focused, uncluttered, a comfortable line length, nothing competing for attention.
- **Very modern and cool, never at the cost of readability.** Put the visual flair in the input, progress, empty states, and transitions, not behind text.
- **Waiting should feel short and transparent.** Processing takes several minutes, so the user always knows what is happening, how far along it is, and roughly how long is left. They can leave and come back.
- **One obvious action per screen.** Zero learning curve.

## Layout

- Left sidebar: the library (collapsible). Main area: the current screen.
- Desktop-first (MacBook, 1280 to 1728 px wide), but fully usable down to about 375 px (sidebar becomes a drawer).

## Screens and states to design

1. **Home / new video**
   - A big, inviting URL input as the hero, with a paste button and a submit button. Pressing `Cmd+V` anywhere on the page fills the input.
   - Accepts every YouTube URL form (`youtube.com/watch`, `youtu.be`, Shorts, with timestamps or playlist parameters).
   - Instant validation: an invalid link shows an inline error; a valid link shows a preview (thumbnail, title, channel, duration) before submitting.
   - If the video is already in the library, say so and offer "Open article" or "Regenerate".
   - First-run empty state: a short, friendly explanation of what Watchless does in 3 steps, and no library items yet.

2. **Processing**
   - Video header at the top (thumbnail, title, channel, duration).
   - Pipeline stepper: Download → Transcribe → Analyze screens → Write article, with status per step (waiting, running, done, failed), elapsed time, an estimated time left, and a progress bar. Transcribe and Analyze screens run in parallel; show that clearly.
   - Show useful live detail where possible: detected language, number of screenshots captured.
   - The user can navigate away (open another article, start another video) and come back; the sidebar shows the job's live status. Refreshing the page reconnects to the running job.
   - A cancel action, with confirmation.

3. **Article streaming**
   - Once writing starts, the article appears live with a subtle streaming cursor.
   - Auto-follow the newest text, but stop following the moment the user scrolls up to read; show a "Jump to latest" button to resume.
   - The table of contents builds itself as headings arrive.

4. **Article reading view (finished)**
   - Video header card: thumbnail (links to YouTube), title, channel, duration, detected language, word count, reading time, date processed.
   - Table of contents: sticky on wide screens, highlighting the current section as you scroll; a collapsible menu on narrow screens.
   - Article body following the design system's reading rules.
   - Timestamp chips `[12:34]` that open YouTube at that moment (in a new tab), with a tooltip "Open at 12:34".
   - Inline screenshots with caption and timestamp; clicking opens a lightbox with left/right navigation through all screenshots.
   - Actions: Copy Markdown, Download `.md`, Regenerate article (reuses the saved transcript, no re-download), Open on YouTube, Delete (with confirmation).
   - A reading progress indicator.
   - Optional reading preferences: font size (3 steps) and theme toggle (system, light, dark).

5. **Library sidebar**
   - Items: thumbnail, title, channel, duration, and status (processing with live progress, done, failed).
   - Search by title or channel, newest first.
   - Empty state for no videos yet.
   - Hover/menu actions: open, regenerate, delete.

6. **Error states** (each with a clear human explanation and a next step, never a raw stack trace)
   - Invalid or unsupported URL
   - Private, age-restricted, region-locked, members-only, or deleted video
   - Live stream still in progress
   - Download blocked by YouTube (suggest trying again later)
   - No Anthropic API credentials set up (show the exact setup command: `ant auth login`, or set `ANTHROPIC_API_KEY`)
   - AI refused or failed mid-article (keep the partial article, offer Retry)
   - Network offline
   - Video has no speech (music only): explain and offer generating from visuals only

7. **Small but important details**
   - Toasts for copy/download/delete success.
   - Keyboard shortcuts: `Cmd+K` focus URL input or search library, `Cmd+Shift+C` copy Markdown, `Esc` close lightbox/dialogs, `[`/`]` toggle sidebar. Show them in a shortcuts dialog (`?`).
   - Full keyboard navigation and visible focus rings, screen-reader labels, `aria-live` announcements for pipeline progress, and `prefers-reduced-motion` support.
   - Browser tab title shows progress while processing (for example "Transcribing 42% · Watchless").

## Deliverables

- High-fidelity designs for every screen and state above, in both light and dark themes.
- Desktop (1440 px) and narrow (375 px) versions of the home, processing, and article reading screens.
- A user flow diagram: paste link → preview → processing → streaming → reading → library, including the error branches.
- Interaction notes for the motion: stepper transitions, streaming text, the jump-to-latest behavior, sidebar collapse, lightbox.
- Use realistic content: a real-feeling Indonesian or English video title, a long article with chapters, timestamps, code, and screenshots, never lorem ipsum.
