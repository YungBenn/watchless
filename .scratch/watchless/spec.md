# Spec: Watchless v1

Status: ready-for-agent

Vocabulary follows `GLOSSARY.md`. The product plan is `IDEA.md`. The approved designs are linked from `IDEA.md` and exported in `design/`.

## Problem Statement

I want to know what a YouTube video says and shows without watching it. Tools like Gemini can only write a truly detailed account of a video when YouTube has a transcript for it. Many videos have none, so my only option is to sit through them. Even when a transcript exists, the on-screen content (slides, code, charts, demos) is lost, and that is often the most important part.

## Solution

Watchless is a local web app on my Mac. I paste a YouTube link and get a complete, very detailed Article about the Video, written in the language the Video is mostly spoken in. Watchless makes its own Transcript from the audio and extracts Frames wherever the picture changes. Claude then writes an Article that keeps every point, example, number and name, follows the Video's chapters, links every timestamp back to YouTube and shows the important Frames inline. The Article streams into the page live. Everything is kept in a Library, so an Article can be reopened instantly, Regenerated without reprocessing, or Resumed after an interruption.

## User Stories

### Submitting a Video

- **1.** As the user, I want to paste a YouTube link into one input, so that starting is a single action.
- **2.** As the user, I want every YouTube URL form accepted (`youtube.com/watch`, `youtu.be`, Shorts, links with timestamps or playlist parameters), so that I never have to clean up a link.
- **3.** As the user, I want `Cmd+V` anywhere on the page to fill the input, so that I don't have to click into it first.
- **4.** As the user, I want a valid link to show the thumbnail, title, channel and duration right away, so that I can confirm it's the right Video before spending time and money.
- **5.** As the user, I want an invalid link to show an inline error, so that I know straight away the link won't work.
- **6.** As the user, I want a Video longer than 3 hours to show its estimated processing time and cost before I submit, so that I can decide whether it's worth it.
- **7.** As the user, I want to be able to go ahead with a long Video after seeing the warning, so that I'm never hard-blocked.
- **8.** As the user, I want to be told when a Video is already in the Library and offered "Open article" or "Regenerate" (complete or partial entry) or "Resume" (incomplete entry), so that I don't reprocess by accident.
- **9.** As the user, I want submitting while another Job is active to be refused with "A video is already processing", so that I know why nothing started.

### Following a Job

- **10.** As the user, I want to see each Stage (download, transcribe, frames, write) with its live progress, so that I know what's happening and roughly how long is left.
- **11.** As the user, I want the Article text to appear as it's written, so that I can start reading before it's finished.
- **12.** As the user, I want the view to follow new text until I scroll up, and then show a "Jump to latest" button, so that streaming never fights my reading.
- **13.** As the user, I want the table of contents to build itself as headings arrive, so that I can see the shape of the Article early.
- **14.** As the user, I want to leave a running Job, use the rest of the app and come back, so that I'm not stuck on one screen.
- **15.** As the user, I want the sidebar to show the active Job's live status, so that I can see progress from anywhere in the app.
- **16.** As the user, I want the browser tab title to show progress (for example "Transcribing 42% · Watchless"), so that I can check on it from another tab.
- **17.** As the user, I want refreshing the page to reconnect to the active Job, so that a reload doesn't lose my view of it.
- **18.** As the user, I want to cancel the active Job after a confirmation, so that I can stop a mistake without a misclick stopping a good Job.
- **19.** As the user, I want a cancelled Job to keep the Stages it finished, so that Resuming later doesn't repeat the slow transcription.
- **20.** As a screen-reader user, I want pipeline progress announced live, so that I can follow the Job without seeing it.

### The Article

- **21.** As the user, I want an Article that keeps every point, example, number and name from the Video, without compressing, so that I never need to watch it.
- **22.** As the user, I want the Article written in the language most of the Video is spoken in, so that nothing is lost in translation.
- **23.** As the user, I want the Article's sections to follow the Video's chapters when it has them, so that its structure matches the Video's.
- **24.** As the user, I want the Article to find its own sensible sections when the Video has no chapters, so that it's still easy to scan.
- **25.** As the user, I want every timestamp in the Article (for example `[12:34]` or `[1:02:34]`) to open the YouTube Video at that moment, so that I can check any claim in the source.
- **26.** As the user, I want important Frames (slides, code, charts, demos) shown inline where they're discussed, so that the visual content isn't lost.
- **27.** As the user, I want to click a Frame to open a lightbox with left/right navigation through all inline Frames, so that I can read slides and code at full size.
- **28.** As the user, I want a Video header showing the Article language, word count and reading time, so that I know what I'm about to read.
- **29.** As the user, I want a sticky table of contents that highlights the current section, so that I always know where I am in a long Article.
- **30.** As the user, I want a reading progress indicator, so that I can see how much is left.
- **31.** As the user, I want to copy the Article as Markdown (`Cmd+Shift+C`) or download it as a `.md` file, so that I can use it elsewhere.
- **32.** As the user, I want a Video with no speech to get a Visuals-only Article written automatically, with a banner explaining there was no speech, so that the Job never stops to ask me.
- **33.** As the user, I want a Partial Article (writing stopped before the end) to stay readable and be clearly marked as cut off, so that I keep what was written and know it's incomplete.

### Library

- **34.** As the user, I want a sidebar listing every Library entry, newest first, so that I can get back to past Videos.
- **35.** As the user, I want a complete Article to open instantly from the Library, so that rereading costs nothing.
- **36.** As the user, I want to search the Library by title or channel, so that I can find a Video quickly.
- **37.** As the user, I want each Library entry to show whether it's incomplete, partial or complete, so that I know which ones need attention.
- **38.** As the user, I want to Resume an incomplete entry from its first unfinished Stage, so that finished work is never repeated.
- **39.** As the user, I want to Regenerate a partial or complete entry from its stored Transcript and Frames, so that I can get a better Article without downloading or transcribing again.
- **40.** As the user, I want the old Article to stay visible and kept while a Regenerate runs, and to stay if the Regenerate fails or is cancelled, so that I never end up with less than I had.
- **41.** As the user, I want to delete a Library entry after a confirmation, so that I can clean up without accidents.
- **42.** As the user, I want Delete disabled for the entry whose Job is running, so that I have to cancel first.
- **43.** As the user, I want a Job interrupted by the server stopping to come back as an incomplete or partial entry with Resume or Regenerate, so that a restart never loses finished work.

### Errors

- **44.** As the user, I want a private, age-restricted, region-locked, members-only or deleted Video to give a plain explanation, so that I know it can't be processed and why.
- **45.** As the user, I want a live stream that's still in progress to be refused with an explanation, so that I know to try again after it ends.
- **46.** As the user, I want "download blocked by YouTube" explained with a next step, so that I know what to try.
- **47.** As the user, I want missing Anthropic credentials to show the setup command, so that I can fix it in one step.
- **48.** As the user, I want Claude refusing or failing mid-Article to keep the Partial Article and offer Regenerate, so that I can recover with one click.
- **49.** As the user, I want losing the network to be explained, so that I don't think the app is broken.
- **50.** As the user, I want every error to say what happened and what to do next, so that I'm never stuck.

### Preferences and access

- **51.** As the user, I want light and dark mode to follow macOS by default, with a system/light/dark choice that's remembered, so that the app fits my setup.
- **52.** As the user, I want three font-size steps for reading, remembered between visits, so that long Articles are comfortable to read.
- **53.** As the user, I want `Cmd+K` to focus the URL input or the Library search, `[` / `]` to toggle the sidebar, `Esc` to close the lightbox and dialogs, and `?` to show all shortcuts, so that I can work from the keyboard.
- **54.** As a keyboard user, I want full keyboard navigation with visible focus rings, so that I can use everything without a mouse.
- **55.** As a screen-reader user, I want every control labelled, so that I know what each one does.
- **56.** As a user who prefers reduced motion, I want animations reduced, so that the app is comfortable to use.
- **57.** As the user, I want the layout to work at 375 px wide, as in the approved design, so that a narrow window still reads well.

### Running it

- **58.** As the user, I want to start the whole app with one command and open it at `localhost`, so that using it needs no ceremony.
- **59.** As the user, I want the downloaded video file deleted once the Transcript and Frames are done, so that the Library doesn't fill my disk.

## Implementation Decisions

### Architecture

- A single Python 3.13 backend (managed with `uv`) built on FastAPI + Uvicorn. It serves both the API and the built frontend, so there is one process and one command to start.
- A Svelte 5 + Vite + TypeScript single-page app, built with Bun. Bun is used only for development and building. In development, Vite proxies `/api` to the backend.
- Storage is plain folders, one per Video, keyed by the YouTube video id. There is no database.

### Backend modules

- **Video reference parser**: turns any accepted YouTube URL form into a video id, or rejects it. Pure function.
- **Video source** (outside boundary): fetches metadata for a video id (title, channel, description, chapters, duration, thumbnail, live status) and downloads a 720p file with audio to a given location, reporting progress. It fails with typed errors: unavailable (private, age-restricted, region-locked, members-only, deleted), live in progress, blocked, network. The real implementation is `yt-dlp`.
- **Transcriber** (outside boundary): turns a video file's audio into timestamped segments plus a language guess, reporting progress, or reports no speech. The real implementation is `mlx-whisper` with `whisper-large-v3-turbo` and `condition_on_previous_text=False`. The language guess is only a transcription hint.
- **Frame extractor**: runs `ffmpeg` scene detection with hardware decoding, scales Frames to 1024 px wide JPEG and enforces a minimum gap between Frames. The cap is max(60, 1 per minute of video), never more than 150, thinned evenly when exceeded. This always runs for real, including in tests.
- **Writer** (outside boundary): takes metadata, the Transcript, Frames with their timestamps and indexes, and a visuals-only flag, and streams Article text. It fails with typed errors: refused, failed partway, missing credentials, network. The real implementation is Claude Opus 5.5 (`claude-opus-5-5`) through the Anthropic Python SDK, with streaming, adaptive thinking, effort `medium`, an output budget of up to 128K tokens and the server-side refusal fallback enabled. The prompt requires:
  - A complete, section-by-section Article that keeps every point, example, number and name.
  - Sections that follow the chapters when present.
  - Writing in the language most of the Transcript is spoken in.
  - Timestamps written as `[m:ss]` or `[h:mm:ss]`.
  - Frame markers `[[F<n>]]` placed where each Frame is discussed.
- **Library store**: reads and writes Library entries.
  - Each entry holds metadata, the Transcript, Frames and the Article, plus the Article's state.
  - The entry state (incomplete, partial, complete) and the next unfinished Stage come from what is on disk, never from memory.
  - Each Stage's output is saved as soon as that Stage finishes.
  - The downloaded video file is kept until both the transcribe and frames Stages are done, then deleted.
  - A Regenerate writes to a temporary Article and replaces the old one only on success.
- **Job runner**: owns the single active Job.
  - Runs Stages in this order: download, then transcribe and frames in parallel, then write.
  - Resume skips Stages whose output already exists. Regenerate runs only the write Stage.
  - Supports cancel, which stops the work and leaves finished Stage output in place.
  - Sends progress, Stage changes, Article text chunks, completion and typed errors to every subscriber.
  - Holds no persistent state. If the server stops, the Job is lost and the Library store reports the entry's true state on next start.
- **Adapter selection**: one setting, read at server start, picks real or fake implementations of the three outside boundaries (Video source, Transcriber, Writer). There is no mocking inside modules.

### HTTP API contract

- `GET /api/preview?url=` returns the video id, title, channel, duration, thumbnail, a long-video estimate (time and cost) when over 3 hours, and the Library entry state if one exists. Invalid URLs and unavailable or live Videos return a typed error.
- `POST /api/jobs` with `{url}` for a new Video, or `{videoId, action: "resume" | "regenerate"}`, starts a Job. It returns `409` with "A video is already processing" if one is active. It also returns `409` (code `stopping`, "This video is still stopping. Try again in a moment.") while a cancelled Job's stalled worker for that Video has not ended yet.
- `GET /api/jobs/current` returns the snapshot (video id, kind, status, Stages and their progress, Article text so far) of the current Job, or of the last finished one so the page can still show how it ended, or nothing.
- `GET /api/jobs/current/events` is a Server-Sent Events stream of the active Job's events. It starts with a snapshot so that a reconnect (including after a page refresh) catches up.
- `DELETE /api/jobs/current` cancels the active Job.
- `GET /api/library?q=` lists Library entries, newest first, filtered by title or channel. Each entry includes its state and whether it has the active Job.
- `GET /api/library/{videoId}` returns an entry's metadata, Article, Frame list and flags (partial, visuals-only).
- `DELETE /api/library/{videoId}` deletes an entry. It returns `409` while that entry has the active Job. It returns the same `stopping` `409` while that Video's stalled worker has not ended.
- Frame images are served as static files from the entry.
- `GET /api/health` reports missing Anthropic credentials, so the UI can show the setup command up front.

### Frontend modules

- **App shell**: sidebar plus main view, theme and font-size preferences in local storage, keyboard shortcuts, tab-title progress.
- **Submit panel**: URL input, global `Cmd+V`, preview card, long-video warning, already-in-Library choices.
- **Job view**: Stage list with progress, live Article stream, smart scroll with "Jump to latest", cancel with confirmation, live region announcements.
- **Article renderer**: Markdown through `marked` and then `DOMPurify`. Timestamps become YouTube links at that time, and `[[F<n>]]` becomes the matching Frame image. It also produces the table of contents (built during streaming too), the Video header (Article language, word count, reading time), the partial and visuals-only banners, copy and download.
- **Lightbox**: Frame viewer with left/right and `Esc`.
- **Library sidebar**: list, search, state badges, live status of the active Job, delete with confirmation.
- **Styling**: plain CSS with the approved design system's tokens (Ember accent, Geist, Literata, Geist Mono). The tokens CSS is imported at the app entry and the fonts are served from the public folder.

### Fixed rules

- Only one Job is active at a time. A Regenerate is also a Job.
- An Article is rewritten in full, never continued from a Partial Article.
- YouTube captions are never used.
- There is no manual override for the Article language.

## Testing Decisions

- Tests check only external behavior seen through the agreed seam, never internals. A good test reads like a user story: "submit this URL, see these Stages, end with this Article in the Library".
- **One seam: the running app.**
  - Backend behavior is tested through the HTTP API, including the SSE stream, against the FastAPI app with the fake adapters selected.
  - UI stories are tested with Playwright against the built frontend served by that same fake-backed server.
- **Fakes only at the three outside boundaries**, each selectable per scenario:
  - **Video source**: returns a tiny fixture video plus metadata (with and without chapters), or each typed error.
  - **Transcriber**: returns a canned Transcript, or no speech.
  - **Writer**: streams a canned Article (with timestamps and `[[F<n>]]` markers), refuses, or fails partway.

  Frame extraction runs real `ffmpeg` on the fixture video.
- **What gets covered through the seam**:
  - URL parsing (every accepted form)
  - Frame cap and thinning
  - Resume skipping finished Stages
  - Regenerate keeping the old Article on failure
  - Cancel keeping finished Stages
  - `409` when busy and on deleting the active entry
  - The entry state after a simulated server restart
  - Visuals-only flow
  - Partial Article flow
  - Timestamp links and Frame rendering
  - Streaming scroll, table of contents, lightbox, shortcuts, preferences
  - Every error state
- There are no unit tests for individual modules beyond this seam.
- There is no prior art: this is a new project.
- A manual end-to-end check with the real adapters on one short real Video (with speech) and one music-only Video is required before calling v1 done, because the fakes can't prove the `yt-dlp`, Whisper and Claude integrations work.

## Out of Scope

- Hosting publicly, multiple users, accounts.
- A Job queue or parallel Jobs.
- Article version history.
- Reading YouTube captions.
- Overriding the Article language, or translating Articles.
- Editing an Article in the app.
- Export formats other than Markdown.
- Playlists or channels (one Video per Job).
- Choosing the Whisper model or the writer model in the UI.

## Further Notes

- Cost for a 1-hour Video is about $0.30-0.80 per Article. Transcription is free and local. Expect 5-10 minutes end to end for a 1-hour Video on the M4.
- Downloading from YouTube is against YouTube's terms of service. Watchless is a personal tool only.
- The design system export's `Implementation.md` assumes SvelteKit paths. Adapt them to the Vite SPA as described in `IDEA.md`.
