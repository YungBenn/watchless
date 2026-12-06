<div align="center">

# Watchless

**Don't watch it. Read it.**

Paste a YouTube link, get a complete, detailed article about the video, even when it has no captions.

[![CI](https://github.com/YungBenn/watchless/actions/workflows/ci.yml/badge.svg)](https://github.com/YungBenn/watchless/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
![Platform: macOS on Apple Silicon](https://img.shields.io/badge/platform-macOS%20%C2%B7%20Apple%20Silicon-lightgrey)
![Python 3.13](https://img.shields.io/badge/python-3.13-3776AB)
![Svelte 5](https://img.shields.io/badge/svelte-5-FF3E00)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screenshot-dark.png">
  <img alt="Watchless showing an Article with its table of contents, timestamps and a Frame" src="docs/screenshot-light.png">
</picture>

</div>

> [!NOTE]
> Watchless is a personal tool that runs only on your own Mac (macOS on Apple Silicon). It is not meant to be hosted as a public service.
>
> - **YouTube**: it downloads Videos with yt-dlp, which YouTube's terms of service do not allow. You are responsible for how you use it.
> - **Cost**: writing an Article calls the Anthropic API with your own credentials, and you pay for that usage. A Claude Pro or Max subscription does not include API usage.

## Why

Tools like Gemini only write a really detailed summary of a YouTube video when the video has a transcript. Many videos have none, which leaves watching them. Watchless makes its own Transcript from the audio and reads the screen from the video's Frames, so every video can be read.

## Features

- **Complete Articles, not summaries.** Every point, example, number, name and caveat is kept, in sections that follow the video's chapters.
- **Works without captions.** Speech is transcribed locally with Whisper on the Apple GPU, in about 100 languages.
- **Sees the screen.** Slides, code, charts and demos are captured at each scene change and placed in the Article where they are discussed.
- **Written in the video's language.** An Indonesian video gives an Indonesian Article, an English one an English Article.
- **Clickable timestamps.** Every `[12:34]` opens the video at that moment.
- **Live progress.** Watch each Stage run, then read the Article as it streams in. Refreshing the page reconnects to the running Job.
- **Library.** Every past Video, searchable and opened instantly. Resume a stopped Job, or Regenerate an Article without downloading or transcribing again.
- **Made for reading.** Table of contents, reading progress, Frame lightbox, three font sizes, light and dark mode, keyboard shortcuts, copy or download as Markdown.
- **Visuals-only videos.** A video with no speech, such as music only, still gets an Article written from its Frames.

## Quick start

You need:

- macOS on Apple Silicon
- [`uv`](https://docs.astral.sh/uv/), [`ffmpeg`](https://ffmpeg.org/) and [Bun](https://bun.sh/) (Bun only builds the page): `brew install uv ffmpeg oven-sh/bun/bun`
- An [Anthropic API](https://console.anthropic.com/) account, separate from a claude.ai subscription
- About 1.5 GB of disk for the Whisper model, downloaded on first use

```sh
git clone https://github.com/YungBenn/watchless.git
cd watchless
make install
ant auth login        # or: export ANTHROPIC_API_KEY=sk-ant-...
make run
```

Open http://127.0.0.1:8765, paste a YouTube link and press **Read it**. A one-hour video takes about 5 to 10 minutes and costs roughly $0.30 to $0.80 in API usage.

To send Claude requests through a proxy such as 9router, copy `.env.example` to `.env` (gitignored) and fill it in; `make run` and `make dev` load it.

## Configuration

Settings are read once when the server starts.

| Setting | Default | What it does |
|---|---|---|
| `PORT` (`WATCHLESS_PORT`) | `8765` | The port, for example `make run PORT=8800`. |
| `WATCHLESS_LIBRARY` | `library/` in the repo | Where Library entries are stored. |
| `ADAPTERS` (`WATCHLESS_ADAPTERS`) | `real` | `fake` swaps yt-dlp, Whisper and Claude for fakes, for example `make run ADAPTERS=fake`. Frames are always extracted for real with ffmpeg. |
| `ANTHROPIC_API_KEY`, `ANTHROPIC_BASE_URL` | none | Anthropic credentials and an optional proxy URL. `ant auth login` works too. |

The Whisper model is cached by Hugging Face in `~/.cache/huggingface`. Set `HF_HOME` to keep it elsewhere.

## Development

| Command | What it does |
|---|---|
| `make install` | Installs backend (`uv sync`) and frontend (`bun install`) dependencies. |
| `make run` | Builds the page if it is out of date, then starts the single server. It serves the API and the built page; neither Bun nor Node runs. |
| `make dev` | Starts the backend plus the Vite dev server with hot reload (it prints its URL). Vite proxies `/api` to the backend. |
| `make gate` | The full check every change must pass: backend format, lint (ruff), typecheck (pyright) and tests (pytest), frontend typecheck (svelte-check), lint (eslint) and build, then Playwright against the built page served by the fake-backed server on a free port. CI runs it on every push and pull request. |

The fake Writer streams a canned Article. Video id `writeRefuse` makes it refuse partway and `writeFailed` makes it fail partway, `writeNoWifi` loses the network partway, ids starting with `flaky` fail partway only the first time, ids starting with `silent` have no speech, and ids starting with `slow` stream slowly enough to cancel; `WATCHLESS_FAKE_CREDENTIALS=missing` makes the credentials missing.

Tests run the real server with the fake adapters: `backend/tests` goes through the HTTP API and the event stream, `frontend/e2e` drives the page with Playwright. The fixture video the fakes return is `backend/src/watchless/fixtures/video.mp4`.

Every E2E test starts from a clean server, so specs run in any order. Specs import `test` and `expect` from `frontend/e2e/fixtures.ts`, not from `@playwright/test` (eslint rejects that import in specs). Its auto fixture calls `POST /api/test/reset` on both test servers before each test: the server lets a running Job finish, forgets it and empties the Library. The reset endpoint exists only with `WATCHLESS_ADAPTERS=fake`. `fixtures.ts` also exports `noKeysURL`, the second server without Anthropic credentials.

The gate never loads the Whisper model. `cd backend && uv run pytest -m real` runs the opt-in real-model check (downloads `whisper-large-v3-turbo` on first use, needs the Apple GPU).

## System design

### Overview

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

### Job pipeline

```mermaid
flowchart LR
    D["download<br/>yt-dlp, 720p"] --> TR["transcribe<br/>Whisper"]
    D --> FR["frames<br/>ffmpeg scene detection"]
    TR --> X["delete video.mp4"]
    FR --> X
    X --> WR["write<br/>Claude streams the Article"]
    WR --> SV["save article.md"]
```

1. **download**: yt-dlp downloads a 720p file with audio into `download/`. Only a finished download is moved to `video.mp4`, so a stopped download never leaves half a Video behind. The metadata goes to `meta.json`: title, channel, description, chapters, duration and thumbnail.
2. **transcribe** and **frames** run at the same time, each in its own worker thread:
   - **transcribe**: `mlx-whisper` (`whisper-large-v3-turbo`) runs on the Apple GPU and writes timestamped segments to `transcript.json`. YouTube captions are never used. When the Video has no speech, the segment list is empty and the Article is written from the Frames alone (a Visuals-only Article).
   - **frames**: ffmpeg saves a 1024 px JPEG at each scene change into `frames/`, keeping a minimum gap between Frames. It saves at most max(60, 1 per minute), never more than 150, thinning them evenly. Their index and time go to `frames.json`.
3. **Delete the video.** Once both have finished, `video.mp4` is deleted. Everything later Stages need is already on disk, and a 720p Video can take 1 GB per hour.
4. **write**: the Writer sends Claude one request with the metadata, the timestamped Transcript and every Frame as an inline image. Claude streams back Markdown:
   - a first `<!-- language: xx -->` line with the Article language, which the server takes off and saves;
   - `[m:ss]` timestamps;
   - `[[F<n>]]` markers where each Frame belongs.

   The text goes to the page as it comes in.
5. **Save**: `article.md` is written in one atomic step, and only once the Article is whole.

Every Stage saves its output as soon as it finishes, so a cancelled or failed Job leaves the finished Stages in place:

- **Resume** starts at the first unfinished Stage.
- **Regenerate** runs only the write Stage, from the saved Transcript and Frames. The old Article stays until the new one is whole.
- If writing stops partway, the text so far is saved as `article.partial.md` and the entry is partial.

### Library entry on disk

```
library/<video-id>/
  meta.json             title, channel, description, chapters, duration, thumbnail
  video.mp4             only between download and write
  transcript.json       {language, segments: [{start, end, text}]}; no segments = no speech
  frames.json           [{index, time, file}]
  frames/0001.jpg ...   the Frames
  article.md            <!-- language: xx --> line, then the Markdown Article
  article.partial.md    instead of article.md when writing stopped partway
```

Every file is written atomically: to a temporary file first, then renamed.

### Backend modules (`backend/src/watchless`)

| Module | Role |
|---|---|
| `__main__.py` | Reads the settings and starts Uvicorn. |
| `app.py` | HTTP API, SSE stream, Frame files and the built page. Turns typed errors into JSON responses. |
| `jobs.py` | Job runner: the single active Job, the Stage order, Resume, Regenerate, cancel and events to subscribers. Blocking work runs in worker threads. |
| `library.py` | Library store: reads and writes entries. Works out each entry's state and next Stage from disk. |
| `video_ref.py` | Turns any YouTube URL form (watch, youtu.be, Shorts, with timestamps or playlist parameters) into a video id. |
| `video_source.py` | Video source: metadata and download through yt-dlp, with typed errors (private, age-restricted, live, blocked, network ...). |
| `transcriber.py` | Transcriber: mlx-whisper, with `condition_on_previous_text=False` to avoid repetition loops on music. |
| `frames.py` | Frame extractor: ffmpeg scene detection, the minimum gap and the cap. |
| `writer.py` | Writer: the prompt, the request and streaming from Claude. Maps API failures to typed errors (missing credentials, refused, failed partway, network). |
| `estimate.py` | Time and cost estimate shown for Videos over 3 hours. |
| `adapters.py` | Picks real or fake versions of the three outside boundaries (Video source, Transcriber, Writer) from `WATCHLESS_ADAPTERS`. |
| `errors.py` | `WatchlessError`: an error code plus a message the user can act on. |

### Writer request

| Setting | Value |
|---|---|
| Model | `claude-opus-5-5`, through the Anthropic Python SDK (`beta.messages.stream`) |
| Thinking | adaptive, effort `medium` |
| Output budget | 128K tokens |
| Refusals | the server-side fallback beta (`server-side-fallback-2026-07-01`, `fallbacks: "default"`) |
| Credentials | `ant auth login`, or `ANTHROPIC_API_KEY`. `ANTHROPIC_BASE_URL` points it at a proxy such as 9router. |

### HTTP API

| Endpoint | What it does |
|---|---|
| `GET /api/health` | Whether Anthropic credentials are set, so the page can show the setup command up front. |
| `GET /api/preview?url=` | Video id, title, channel, duration and thumbnail. Also the long-video estimate and the Library entry state, when there is one. |
| `POST /api/jobs` | Starts a Job: `{url}` for a new Video, or `{videoId, action: "resume" \| "regenerate"}`. Returns `409` while another Job runs, or while a cancelled Job for this Video is still stopping. |
| `GET /api/jobs/current` | Snapshot of the current Job, or of the last finished one: Stages, progress and the Article so far. |
| `GET /api/jobs/current/events` | SSE stream. It opens with a snapshot, then sends `stage`, `progress`, `frames`, `no_speech`, `language`, `article`, `done`, `error` and `cancelled`. |
| `DELETE /api/jobs/current` | Cancels the Job; finished Stage output stays. |
| `GET /api/library?q=` | Entries newest first, filtered by title or channel, each with its state. |
| `GET /api/library/{videoId}` | One entry: metadata, Article, language, Frames, and the partial and visuals-only flags. |
| `DELETE /api/library/{videoId}` | Deletes an entry. Returns `409` while its Job runs. |
| `GET /api/library/{videoId}/frames/{name}` | One Frame image. |

### Frontend (`frontend/src`)

| Part | Role |
|---|---|
| `App.svelte` | Shell: sidebar and main view, keyboard shortcuts, progress in the tab title. |
| `SubmitPanel.svelte` | URL input, `Cmd+V` anywhere on the page, preview card, long-video warning, already-in-Library choices. |
| `JobView.svelte` | Stage list with progress, the live Article stream, smart scroll with "Jump to latest", cancel. |
| `EntryView.svelte`, `Reading.svelte` | The reading view: Video header, table of contents, banners, copy and download. |
| `Lightbox.svelte` | Frame viewer with left/right keys and `Esc`. |
| `Sidebar.svelte` | Library list, search, state badges, live Job status, delete. |
| `SetupCredentials.svelte` | Setup command shown when credentials are missing. |
| `lib/api.ts` | Typed API calls. |
| `lib/article.ts` | Markdown rendering through `marked` and `DOMPurify`. Turns `[12:34]` into YouTube links and `[[F3]]` into Frame images, and builds the table of contents. |
| `lib/*.svelte.ts` | Shared state: the Job (including its SSE subscription), Library, preferences (theme, font size) and UI. |

Styling is plain CSS with the design system's tokens, for light and dark mode.

### Testing

All tests go through one seam: the running app with the fake adapters. Fakes exist only for YouTube, Whisper and Claude. Frames are always extracted for real by ffmpeg.

- `backend/tests` drives the HTTP API and the SSE stream.
- `frontend/e2e` drives the built page with Playwright.
- `make gate` runs both, plus format, lint, types and the build.

## How it was built

Watchless was planned and built with Claude Code. The planning files are kept in the repo for anyone curious about the process:

| Path | What it holds |
|---|---|
| `IDEA.md` | The original idea: the problem, the decisions made and why, the tech stack, and cost estimates. |
| `GLOSSARY.md` | The project's vocabulary (Video, Transcript, Frame, Article, Job, Stage ...), used the same way in code, docs and UI. |
| `prompts/` | The prompts used to make the design system and the UI/UX canvas in Claude Design. |
| `design/Watchless Design System.zip` | The design system export: tokens, components, fonts and a specimen Article. |
| `docs/human-actions.md` | Steps only a person can do, such as connecting the Anthropic API and checking the real tools on real Videos. |

## Contributing

Contributions are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md) for setup and the checks a change must pass, and [SECURITY.md](SECURITY.md) to report a vulnerability. This project follows the [Contributor Covenant](CODE_OF_CONDUCT.md).

## License

Watchless is released under the [MIT License](LICENSE). The bundled fonts keep their own license, the SIL Open Font License 1.1: Geist and Geist Mono ([`OFL-Geist.txt`](frontend/public/fonts/OFL-Geist.txt)) and Literata ([`OFL-Literata.txt`](frontend/public/fonts/OFL-Literata.txt)).
