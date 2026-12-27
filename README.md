<div align="center">

<img src="frontend/public/favicon.svg" alt="" width="96" height="96">

# Watchless

**Don't watch it. Read it.**

Paste a YouTube link, get a complete, detailed article about the video, even when it has no captions.

[![CI](https://github.com/YungBenn/watchless/actions/workflows/ci.yml/badge.svg)](https://github.com/YungBenn/watchless/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
![Platform: macOS on Apple Silicon](https://img.shields.io/badge/platform-macOS%20%C2%B7%20Apple%20Silicon-lightgrey)
![Python 3.13](https://img.shields.io/badge/python-3.13-3776AB)
![Svelte 5](https://img.shields.io/badge/svelte-5-FF3E00)

<p>
  <a href="#features">Features</a> ·
  <a href="#installation">Installation</a> ·
  <a href="#usage">Usage</a> ·
  <a href="#configuration">Configuration</a> ·
  <a href="#architecture">Architecture</a> ·
  <a href="CONTRIBUTING.md">Contributing</a>
</p>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screenshot-dark.png">
  <img alt="Watchless showing an Article with its contents, timestamps and video details" src="docs/screenshot-light.png">
</picture>

</div>

> [!NOTE]
> Watchless is a personal tool that runs only on your own Mac (macOS on Apple Silicon). It is not meant to be hosted as a public service.
>
> - **YouTube**: it downloads Videos with yt-dlp, which YouTube's terms of service do not allow. You are responsible for how you use it.
> - **Cost**: writing an Article calls the Anthropic API with your own credentials, and you pay for that usage. A Claude Pro or Max subscription does not include API usage.

## Table of contents

- [About](#about)
- [Features](#features)
- [How it works](#how-it-works)
- [Architecture](#architecture)
- [Installation](#installation)
- [Usage](#usage)
- [Configuration](#configuration)
- [Troubleshooting](#troubleshooting)
- [Development](#development)
- [Contributing](#contributing)
- [Security](#security)
- [License](#license)
- [Acknowledgements](#acknowledgements)

## About

Tools like Gemini only write a really detailed summary of a YouTube video when the video has a transcript. Many videos have none, which leaves watching them. Watchless makes its own Transcript from the audio and reads the screen from the video's Frames, so every video can be read.

## Features

- **Complete Articles, not summaries.** Every point, example, number, name and caveat is kept, in sections that follow the video's chapters.
- **Works without captions.** Speech is transcribed locally with Whisper on the Apple GPU, in about 100 languages.
- **Sees the screen.** Slides, code, charts and demos are captured once they are complete, never while the screen is still empty, and placed in the Article where they are discussed.
- **Written in the video's language.** An Indonesian video gives an Indonesian Article, an English one an English Article.
- **Clickable timestamps.** Every `[12:34]` opens the video at that moment.
- **Live progress.** Watch each Stage run, then read the Article as it streams in. Refreshing the page reconnects to the running Job.
- **Library.** Every past Video, opened instantly from a `Cmd+K` search or a slide-over rail. The start page picks up the Articles you were reading where you left them. Resume a stopped Job, or Regenerate an Article without downloading or transcribing again.
- **Made for reading.** Table of contents, reading progress, Frame lightbox, three font sizes, light and dark mode, keyboard shortcuts, copy or download as Markdown. On a phone, the reading tools sit in a floating bar.
- **Visuals-only videos.** A video with no speech, such as music only, still gets an Article written from its Frames.

## How it works

```mermaid
flowchart LR
    D["Download<br/>yt-dlp"] --> T["Transcribe<br/>Whisper, on your Mac"]
    D --> F["Frames<br/>ffmpeg finds each picture"]
    T --> W["Write<br/>Claude streams the Article"]
    F --> W
```

1. **Download**: yt-dlp fetches a 720p copy of the Video and its details.
2. **Transcribe** and **Frames** run side by side: Whisper turns the audio into a timestamped Transcript, and ffmpeg saves a Frame of each picture the Video shows, once it is complete. The Video file is deleted afterwards.
3. **Write**: Claude reads the Transcript and every Frame and streams the Article back, with timestamps and the Frames in place.

Everything is saved in a local Library folder, one folder per Video. A stopped Job keeps its finished Stages, so it can resume where it stopped.

## Architecture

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

- **One process.** Uvicorn runs the FastAPI app, which serves both the API and the built page. There is no database, queue or second server.
- **Disk is the only truth.** Each Library entry is a folder named after the YouTube video id, and every file is written atomically. Whether an entry is incomplete, partial or complete is always worked out from the files in its folder.
- **One Job at a time.** The Job runner runs the Stages in worker threads and sends every event to all subscribers over Server-Sent Events, so refreshing the page or opening a second tab reconnects to the running Job.
- **Three outside boundaries.** YouTube, Whisper and Claude each sit behind an adapter with a fake version. The tests run the real server with the fakes, so the whole app is tested end to end without downloads or API costs.

A Library entry on disk:

```
library/<video-id>/
  meta.json             title, channel, description, chapters, duration, thumbnail
  transcript.json       timestamped segments; none means no speech
  frames.json           index and time of each Frame
  frames/0001.jpg ...   the Frames
  article.md            the Article, or article.partial.md when writing stopped partway
```

### Tech stack

| Layer | Built with |
|---|---|
| Server | Python 3.13, FastAPI, Uvicorn |
| Download | yt-dlp |
| Transcription | mlx-whisper (`whisper-large-v3-turbo`) on the Apple GPU |
| Frames | ffmpeg scene detection and edge maps |
| Writing | Claude Opus 5.5 through the Anthropic Python SDK, streamed |
| Page | Svelte 5, TypeScript, Vite, `marked` and `DOMPurify`, plain CSS |
| Tests | pytest through the HTTP API, Playwright against the built page |

[docs/architecture.md](docs/architecture.md) goes deeper: each Stage of the pipeline, the backend modules, the Claude request settings, the HTTP API and the frontend parts.

## Installation

### Requirements

- macOS on Apple Silicon
- [`uv`](https://docs.astral.sh/uv/), [`ffmpeg`](https://ffmpeg.org/) and [Bun](https://bun.sh/) (Bun only builds the page)
- An [Anthropic API](https://console.anthropic.com/) account, separate from a claude.ai subscription
- About 1.5 GB of disk for the Whisper model, downloaded on first use

```sh
brew install uv ffmpeg oven-sh/bun/bun
```

### Set up

```sh
git clone https://github.com/YungBenn/watchless.git
cd watchless
make install
ant auth login        # or: export ANTHROPIC_API_KEY=sk-ant-...
make run
```

Then open http://127.0.0.1:8765.

## Usage

1. Paste a YouTube link into the field, or press `Cmd+V` anywhere on the page. A preview of the Video appears.
2. Press **Read it**. The Job page shows each Stage, then the Article as it is written.
3. When the Job finishes, the Article opens in the reading view. It is saved in your Library.

A one-hour video takes about 5 to 10 minutes and costs roughly $0.30 to $0.80 in API usage. Videos over 3 hours show an estimate first.

Only one Video is processed at a time. You can leave a running Job, read something else, and come back from the status button in the top bar.

### Keyboard shortcuts

| Keys | Action |
|---|---|
| `Cmd+K` | Search the Library |
| `[` or `]` | Show or hide the Library rail |
| `Cmd+V` | Paste a YouTube link from anywhere on the page |
| `Cmd+Shift+C` | Copy the Article as Markdown |
| `←` / `→` | Previous or next Frame in the lightbox |
| `Esc` | Close a dialog, the lightbox or the rail |
| `?` | Show every shortcut |

## Configuration

Settings are read once when the server starts.

| Setting | Default | What it does |
|---|---|---|
| `PORT` (`WATCHLESS_PORT`) | `8765` | The port, for example `make run PORT=8800`. |
| `WATCHLESS_LIBRARY` | `library/` in the repo | Where Library entries are stored. |
| `ADAPTERS` (`WATCHLESS_ADAPTERS`) | `real` | `fake` swaps yt-dlp, Whisper and Claude for fakes, for example `make run ADAPTERS=fake`. Frames are always extracted for real with ffmpeg. |
| `ANTHROPIC_API_KEY`, `ANTHROPIC_BASE_URL` | none | Anthropic credentials and an optional proxy URL. `ant auth login` works too. |

To send Claude requests through a proxy such as 9router, copy `.env.example` to `.env` (gitignored) and fill it in; `make run` and `make dev` load it.

The Whisper model is cached by Hugging Face in `~/.cache/huggingface`. Set `HF_HOME` to keep it elsewhere.

## Troubleshooting

**The page asks me to connect Claude.** Watchless found no Anthropic credentials. Run `ant auth login`, or set `ANTHROPIC_API_KEY` and restart `make run` from the same Terminal, then press **Check again**. Downloading and transcribing work without credentials.

**"A video is already processing".** Only one Job runs at a time. Open it from the button in the message or the top bar, and wait for it to finish or cancel it.

**A Job stopped partway.** The finished Stages are kept. Open the Video from the Library and press **Resume** to continue from the first unfinished Stage. If writing stopped partway, the text so far is kept as a Partial Article, and **Regenerate** writes it again in full.

**The first Video is slow to transcribe.** The Whisper model (about 1.5 GB) downloads on first use.

## Development

| Command | What it does |
|---|---|
| `make install` | Installs backend (`uv sync`) and frontend (`bun install`) dependencies. |
| `make run` | Builds the page if it is out of date, then starts the single server. It serves the API and the built page; neither Bun nor Node runs. |
| `make dev` | Starts the backend plus the Vite dev server with hot reload (it prints its URL). Vite proxies `/api` to the backend. |
| `make gate` | The full check every change must pass: backend format, lint (ruff), typecheck (pyright) and tests (pytest), frontend typecheck (svelte-check), lint (eslint) and build, then Playwright against the built page. Run it before you push. CI runs the same checks on pull requests and pushes to `main`, except changes to docs only and pull request merge commits: the backend tests on macOS, the rest on Linux. |

`make dev ADAPTERS=fake` runs without YouTube, Whisper or Claude. [CONTRIBUTING.md](CONTRIBUTING.md) lists the fake Video ids that trigger each error and explains how the tests work.

### Project structure

```
backend/    FastAPI server, Job pipeline and Library store (Python 3.13)
frontend/   Svelte 5 page and Playwright E2E tests
docs/       Architecture, screenshots and the manual steps in human-actions.md
prompts/    Prompts used to make the first design in Claude Design
```

Code, UI and docs use the terms in [GLOSSARY.md](GLOSSARY.md). [IDEA.md](IDEA.md) records the original idea, the decisions, the cost estimates and the links to the design in Claude Design.

## Contributing

Contributions are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md) for setup and the checks a change must pass. For anything bigger than a small fix, open an issue first. This project follows the [Contributor Covenant](CODE_OF_CONDUCT.md).

## Security

Please report vulnerabilities privately, as described in [SECURITY.md](SECURITY.md), not in public issues.

## License

Watchless is released under the [MIT License](LICENSE). The bundled fonts keep their own license, the SIL Open Font License 1.1: Geist and Geist Mono ([`OFL-Geist.txt`](frontend/public/fonts/OFL-Geist.txt)) and Newsreader ([`OFL-Newsreader.txt`](frontend/public/fonts/OFL-Newsreader.txt)).

## Acknowledgements

- [yt-dlp](https://github.com/yt-dlp/yt-dlp) for downloads, [mlx-whisper](https://github.com/ml-explore/mlx-examples/tree/main/whisper) for transcription and [FFmpeg](https://ffmpeg.org/) for Frames
- [Claude](https://www.anthropic.com/claude) for writing the Articles
- [FastAPI](https://fastapi.tiangolo.com/) and [Svelte](https://svelte.dev/)
- [Geist](https://vercel.com/font) and [Newsreader](https://github.com/productiontype/Newsreader) fonts

Watchless was planned and built with [Claude Code](https://claude.com/claude-code).
