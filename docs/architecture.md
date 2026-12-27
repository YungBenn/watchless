# Architecture

How Watchless is put together: one local server, a Job pipeline, and a Library kept as plain files on disk. For setup and day-to-day use, see the [README](../README.md).

## Overview

```mermaid
flowchart LR
    B["Browser<br/>Svelte 5 SPA"] -- "HTTP /api" --> S["FastAPI server<br/>(one process)"]
    S -- "SSE events" --> B
    S --> J["Job runner"]
    J --> VS["Video source<br/>yt-dlp"]
    J --> T["Transcriber<br/>mlx-whisper"]
    J --> F["Frame extractor<br/>ffmpeg"]
    J --> W["Writer<br/>Claude Opus 5.5"]
    J <--> L[("Library<br/>library/&lt;video-id&gt;/")]
    S <--> L
    VS -.-> YT(("YouTube"))
    W -.-> A(("Anthropic API<br/>or a proxy"))
```

- **One process.** Uvicorn runs the FastAPI app, which serves the API and the built page (`frontend/dist`). There is no database, queue or second server.
- **Disk is the only truth.** Each Library entry is a folder named after the YouTube video id. A Job keeps no state of its own: whether an entry is incomplete, partial or complete is always worked out from the files in its folder.
- **One Job at a time.** Starting a second one returns `409` "A video is already processing". The Job runner sends every event to all subscribers, so refreshing the page or opening a second tab reconnects to the running Job.

## Job pipeline

```mermaid
flowchart LR
    D["download<br/>yt-dlp, 720p"] --> TR["transcribe<br/>Whisper"]
    D --> FR["frames<br/>ffmpeg finds each picture"]
    TR --> X["delete video.mp4"]
    FR --> X
    X --> WR["write<br/>Claude streams the Article"]
    WR --> SV["save article.md"]
```

1. **download**: yt-dlp downloads a 720p file with audio into `download/`. Only a finished download is moved to `video.mp4`, so a stopped download never leaves half a Video behind. The metadata goes to `meta.json`: title, channel, description, chapters, duration and thumbnail.
2. **transcribe** and **frames** run at the same time, each in its own worker thread:
   - **transcribe**: `mlx-whisper` (`whisper-large-v3-turbo`) runs on the Apple GPU and writes timestamped segments to `transcript.json`. YouTube captions are never used. When the Video has no speech, the segment list is empty and the Article is written from the Frames alone (a Visuals-only Article).
   - **frames**: ffmpeg reads the Video once, noting hard cuts and, twice a second, a small edge map that shows where the picture has lines, text or texture. From those, each picture in the Video (a slide, a drawing, a shot) gives one Frame, taken once it is complete rather than when it first appears:
     - drawing or adding to a picture keeps it the same picture; wiping it or moving on starts the next, also without a hard cut;
     - a change in one part of the screen, such as another file in an editor or a dialog in an app, also starts the next picture, though the menus around it stay. Someone moving, in full or in a corner, does not;
     - a shot that goes on without rest gives a Frame about every 20 seconds, when it looks different by then;
     - empty pictures give no Frame, and neither does one that was already shown. A logo that is always on screen does not count as content. A Video with nothing but empty pictures still gets one Frame;
     - a drawing that takes minutes is also shown on the way there.

     Each Frame is saved into `frames/` as a JPEG up to 1280 px wide, with a minimum gap between Frames. There are at most max(60, 1 per minute), never more than 150; past that, the pictures shown longest are kept, spread evenly. Together they stay small enough for one request to Claude. Their index and time go to `frames.json`.
3. **Delete the video.** Once both have finished, `video.mp4` is deleted. Everything later Stages need is already on disk, and a 720p Video can take 1 GB per hour.
4. **write**: the Writer sends Claude one request with the metadata, the timestamped Transcript and every Frame as an inline image. Claude streams back Markdown:
   - a first `<!-- language: xx -->` line with the Article language, which the server takes off and saves;
   - `[m:ss]` timestamps;
   - `[[F<n>: caption]]` markers where each Frame belongs, with one line on what it shows. Articles written before captions have `[[F<n>]]`, which still works.

   The prompt also asks for an opening paragraph, plain written prose instead of transcribed speech, names and terms corrected from the title, description and Frames, and that Claude weighs each Frame before writing and places every one that helps the reader, beside the paragraph about what it shows.

   The text goes to the page as it comes in.
5. **Save**: `article.md` is written in one atomic step, and only once the Article is whole.

Every Stage saves its output as soon as it finishes, so a cancelled or failed Job leaves the finished Stages in place:

- **Resume** starts at the first unfinished Stage.
- **Regenerate** runs only the write Stage, from the saved Transcript and Frames. The old Article stays until the new one is whole.
- If writing stops partway, the text so far is saved as `article.partial.md` and the entry is partial.

## Library entry on disk

```
library/<video-id>/
  meta.json             title, channel, description, chapters, duration, thumbnail
  video.mp4             only between download and write
  transcript.json       {language, segments: [{start, end, text}]}; no segments = no speech
  frames.json           [{index, time, file}]
  frames/0001.jpg ...   the Frames
  article.md            <!-- language: xx --> line, then the Markdown Article with its [[F<n>: caption]] markers
  article.partial.md    instead of article.md when writing stopped partway
```

Every file is written atomically: to a temporary file first, then renamed.

## Backend modules (`backend/src/watchless`)

| Module | Role |
|---|---|
| `__main__.py` | Reads the settings and starts Uvicorn. |
| `app.py` | HTTP API, SSE stream, Frame files and the built page. Turns typed errors into JSON responses. |
| `jobs.py` | Job runner: the single active Job, the Stage order, Resume, Regenerate, cancel and events to subscribers. Blocking work runs in worker threads. |
| `library.py` | Library store: reads and writes entries. Works out each entry's state and next Stage from disk. |
| `video_ref.py` | Turns any YouTube URL form (watch, youtu.be, Shorts, with timestamps or playlist parameters) into a video id. |
| `video_source.py` | Video source: metadata and download through yt-dlp, with typed errors (private, age-restricted, live, blocked, network ...). |
| `transcriber.py` | Transcriber: mlx-whisper, with `condition_on_previous_text=False` to avoid repetition loops on music. |
| `frames.py` | Frame extractor: finds the pictures in a Video with ffmpeg, picks when each is complete, skips empty ones, and keeps the minimum gap and the cap. |
| `writer.py` | Writer: the prompt, the request and streaming from Claude. Maps API failures to typed errors (missing credentials, refused, failed partway, network). |
| `estimate.py` | Time and cost estimate shown for Videos over 3 hours. |
| `adapters.py` | Picks real or fake versions of the three outside boundaries (Video source, Transcriber, Writer) from `WATCHLESS_ADAPTERS`. |
| `errors.py` | `WatchlessError`: an error code plus a message the user can act on. |

## Writer request

| Setting | Value |
|---|---|
| Model | `claude-opus-5-5`, through the Anthropic Python SDK (`beta.messages.stream`) |
| Thinking | adaptive, effort `medium` |
| Output budget | 128K tokens |
| Refusals | the server-side fallback beta (`server-side-fallback-2026-07-01`, `fallbacks: "default"`) |
| Credentials | `ant auth login`, or `ANTHROPIC_API_KEY`. `ANTHROPIC_BASE_URL` points it at a proxy such as 9router. |

## HTTP API

| Endpoint | What it does |
|---|---|
| `GET /api/health` | Whether Anthropic credentials are set, so the page can show the setup command up front. |
| `GET /api/preview?url=` | Video id, title, channel, duration and thumbnail. Also the long-video estimate and the Library entry state, when there is one. |
| `POST /api/jobs` | Starts a Job: `{url}` for a new Video, or `{videoId, action: "resume" \| "regenerate"}`. Returns `409` while another Job runs, or while a cancelled Job for this Video is still stopping. |
| `GET /api/jobs/current` | Snapshot of the current Job, or of the last finished one: Stages, progress and the Article so far. |
| `GET /api/jobs/current/events` | SSE stream. It opens with a snapshot, then sends `stage`, `progress`, `frames`, `no_speech`, `language`, `article`, `done`, `error` and `cancelled`. |
| `DELETE /api/jobs/current` | Cancels the Job; finished Stage output stays. |
| `GET /api/library?q=` | Entries newest first, filtered by title or channel, each with its state. |
| `GET /api/library/{videoId}` | One entry: metadata, Article, language, Frames, the partial and visuals-only flags, and the rough cost of a Regenerate. |
| `DELETE /api/library/{videoId}` | Deletes an entry. Returns `409` while its Job runs. |
| `GET /api/library/{videoId}/frames/{name}` | One Frame image. |

## Frontend (`frontend/src`)

| Part | Role |
|---|---|
| `App.svelte` | Shell: picks the start page, Job page or reading view, keyboard shortcuts, progress in the tab title. |
| `TopBar.svelte` | Logo, breadcrumb, Library search button, live Job status and the light/dark switch. |
| `Home.svelte` | Start page: the link field, Continue reading and recently read Videos. |
| `SubmitPanel.svelte` | URL input, `Cmd+V` anywhere on the page, preview card, long-video warning, already-in-Library choices. |
| `ContinueStack.svelte` | The stack of Articles to continue reading, each at the section where it was left. |
| `JobView.svelte` | Stage list with progress, the live Article stream, cancel, and what to do when a Job stops. |
| `EntryView.svelte`, `Reading.svelte` | The reading view: contents, video details, notices, font size, copy and download. |
| `Article.svelte` | The rendered Article, shared by the Job page and the reading view, with smart scroll and "Jump to latest". |
| `RegenerateDialog.svelte` | Asks before a Regenerate and shows its rough cost. Every Regenerate button opens it. |
| `Palette.svelte` | `Cmd+K` Library search. |
| `Rail.svelte` | Library rail: list, filter, state badges, delete. |
| `Setup.svelte` | Setup commands shown when credentials are missing. |
| `Lightbox.svelte` | Frame viewer with left/right keys and `Esc`. |
| `Shortcuts.svelte` | The keyboard shortcut list. |
| `lib/api.ts` | Typed API calls. |
| `lib/article.ts` | Markdown rendering through `marked` and `DOMPurify`. Turns `[12:34]` into YouTube links and `[[F3: caption]]` into captioned Frame images, and builds the table of contents. |
| `lib/progress.ts` | Where each Article was left, kept in the browser's local storage. |
| `lib/*.svelte.ts` | Shared state: the Job (including its SSE subscription), Library, preferences (theme, font size) and UI. |

Styling is plain CSS in `styles/app.css`: one set of tokens for light and dark mode, and the shared controls.

## Testing

All tests go through one seam: the running app with the fake adapters. Fakes exist only for YouTube, Whisper and Claude. Frames are always extracted for real by ffmpeg.

- `backend/tests` drives the HTTP API and the SSE stream.
- `frontend/e2e` drives the built page with Playwright.
- `make gate` runs both, plus format, lint, types and the build.
