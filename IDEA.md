# Watchless

Paste a YouTube link, get a complete, super detailed article about the video, even when the video has no transcript or captions. The app listens to the audio and looks at the screen, so you never have to watch the video.

## Problem

Gemini (and similar tools) can only make a really detailed summary of a YouTube video when the video has a transcript. Many videos have none, so the only option left is watching them. Watchless removes that limit by making its own transcript from the audio and reading the visuals from the video frames.

## Final decisions

| Decision | Choice |
|---|---|
| Where it runs | Locally on my Mac (M4, 16 GB), opened at `localhost` in the browser. Only I use it. |
| Writer AI | Claude Opus 5.5 (`claude-opus-5-5`) via the Anthropic API |
| Article language | The language most of the video is spoken in (Indonesian video gives an Indonesian article, English gives English, etc.). No manual override |
| Visuals | Included: on-screen content (slides, code, charts, demos) is captured as Frames and used in the article |
| Transcript source | Always Whisper. YouTube's own captions are ignored, for one code path and consistent timestamps |
| Jobs | One active Job at a time. Submitting, Resuming or Regenerating while a Job runs is refused with "A video is already processing" |
| Vocabulary | Terms (Video, Transcript, Frame, Article, Job, Stage, Resume, Regenerate, Library entry) are defined in `GLOSSARY.md` |

## Tech stack

| Part | Choice | Why |
|---|---|---|
| Language | Python 3.13, managed with `uv` | The best transcription and download tools are Python |
| Video download | `yt-dlp` | Standard, reliable YouTube downloader; works well from a home connection |
| Speech-to-text | `mlx-whisper` with `whisper-large-v3-turbo` | Free, runs fast on Apple Silicon, ~100 languages, automatic language detection |
| Screen capture | `ffmpeg` scene detection and edge maps | Saves a Frame of each picture once it is complete, so no empty or near-duplicate Frames |
| Article writer | Claude Opus 5.5 (Anthropic Python SDK) | Long, faithful, detailed writing; reads transcript and Frames together; streams the article live |
| Web server | FastAPI + Uvicorn | Small and fast; sends live progress to the page (Server-Sent Events) |
| Frontend | Svelte 5 + Vite + TypeScript (single-page app, not SvelteKit) | Compiles to tiny plain JavaScript (~10-20 KB), fine-grained reactivity suits live streaming text, components read like HTML |
| Frontend runtime | Bun (package manager, script runner, test runner) | Much faster installs and script startup than npm/Node, runs TypeScript natively, one tool instead of several |
| Article rendering | `marked` (Markdown) + `DOMPurify` (sanitizing) | Safe, fast Markdown rendering |
| Styling | Plain CSS with CSS variables | Light/dark mode without Tailwind or a UI kit; the page is small enough not to need one |
| Storage | Plain folders: `library/<video-id>/` | Transcript, Frames and article saved per video. Reopening is instant; an article can be rewritten without transcribing again |

## How it works

```
Paste URL
  → yt-dlp downloads the video (720p) + metadata (title, channel, description, chapters, duration)
  → in parallel:
      ├─ mlx-whisper transcribes the audio into timestamped text (language auto-detected)
      └─ ffmpeg saves a Frame of each picture, once it is complete
  → Claude receives: transcript with timestamps + Frames with timestamps + chapters + description
  → the article streams into the page live
  → everything is saved to library/<video-id>/; the downloaded video file is deleted
```

### Frontend decisions

- **Why a framework**: the page has live, changing state (pipeline stages, token-by-token article streaming, Library rail and search, reconnecting to a running job, dark mode). Svelte keeps that tidy where plain JavaScript would need manual DOM updates.
- **Why Svelte 5**: smallest and fastest of the mainstream options with no virtual DOM, and the easiest to read. Alternatives considered: SolidJS (fast but smaller community), React and Vue (heavier than needed), plain HTML + JS (gets messy as features grow).
- **Why not SvelteKit or Next.js**: they are full-stack frameworks with server rendering and routing, which the Python backend already handles. They would mean running two servers for no gain.
- **Why Bun**: Bun is the runtime and package manager for all frontend tooling (`bun install`, `bun run dev`, `bun run build`, `bun test`). It installs packages far faster than npm, runs TypeScript without extra setup, and replaces npm + Node + a separate test runner with one tool. Vite runs on top of Bun.
- **Development**: `bun run dev` starts the Vite dev server with hot reload, proxying `/api` calls to FastAPI.
- **Running for real**: `bun run build` outputs static files that FastAPI serves, so the app starts with one command and neither Bun nor Node is needed at runtime.

### Pipeline details

1. **Download**: one 720p download with audio. Collect title, channel, description, chapters and duration, since chapters give the article its natural structure.
2. **Transcribe**: `whisper-large-v3-turbo`, language auto-detected (used only as a transcription hint; Claude picks the Article language from the whole transcript), `condition_on_previous_text=False` to avoid Whisper's repetition loops on music or silence. Only one transcription runs at a time (it uses the whole GPU).
3. **Frames**: ffmpeg with hardware decoding finds each picture the Video shows and saves it once it is complete, as a JPEG up to 1280 px wide, with no empty pictures, a minimum gap between Frames, and a cap of 60 Frames or 1 per minute of video, whichever is larger, never more than 150 (evenly thinned if there are more) to control cost.
4. **Write**: Claude Opus 5.5, streaming, adaptive thinking, effort `medium`, large output budget (up to 128K tokens) so long videos are never cut off. Server-side refusal fallback enabled. The prompt asks for a complete, section-by-section article that keeps every point, example, number and name, with no compressing.
5. **Save**: `library/<video-id>/` holds `meta.json`, `transcript.json`, `frames/`, `article.md`. Each Stage's output is saved as soon as it finishes, so a cancelled or failed Job leaves an incomplete Library entry that can be Resumed.

### Job lifecycle

- A Library entry is **incomplete** (no Article yet), **partial** (writing stopped before the end) or **complete**.
- **Resume** (incomplete entry): starts a Job at the first unfinished Stage.
- **Regenerate** (partial or complete entry): a Job that runs only the write Stage and rewrites the whole Article. The old Article stays visible and on disk until the new one finishes; if the new one fails or is cancelled, the old one is kept. No version history.
- A partial Article stays readable and is clearly marked as cut off.
- If the server stops mid-Job, the Job is lost; on next start its entry shows as incomplete or partial with Resume or Regenerate. No persisted queue.
- Delete is disabled for the entry whose Job is running; cancel first.

## Features

- **Super detailed article** in the video's own language, with sections that follow the video's chapters, keeping every point, example and number.
- **Clickable timestamps**: every `[12:34]` in the article opens the YouTube video at that exact moment.
- **Frames inside the article**: important slides, code and charts appear where they are discussed (Claude places frame markers like `[[F12: caption]]`, which the page turns into captioned images).
- **Live progress**: download → transcribe → analyze screens → write, then the article text appears as it is generated. Refreshing the page reconnects to a job in progress.
- **Library**: all past videos, opened instantly from a `Cmd+K` search or a slide-over rail. The start page shows the most recent ones and a stack of Articles to continue reading where they were left.
- **Copy or download** the article as Markdown.
- **Light and dark mode** following the macOS setting.

### UX features

- **Video preview before submitting**: a valid link instantly shows the thumbnail, title, channel and duration; an invalid link shows an inline error. Every YouTube URL form is accepted (`youtube.com/watch`, `youtu.be`, Shorts, links with timestamps or playlist parameters). `Cmd+V` anywhere on the page fills the input.
- **Already-in-library detection**: if the video was processed before, offer "Open article" or "Regenerate" (complete or partial entry) or "Resume" (incomplete entry) instead of processing it again.
- **Long video warning**: videos over 3 hours show the estimated time and cost before submitting, then can go ahead.
- **Cancel a running job**, with confirmation. The user can also leave a running job, use the rest of the app, and come back; the top bar shows its live status and the browser tab title shows progress (for example "Transcribing 42% · Watchless").
- **Smart streaming scroll**: the view follows new text, stops following when the user scrolls up to read, and shows a "Jump to latest" button. The table of contents builds itself as headings arrive.
- **Reading view extras**: sticky table of contents that highlights the current section, reading progress indicator, Frame lightbox with left/right navigation, and a video header with the Article language, word count and reading time.
- **Regenerate article** from the saved transcript and Frames, without downloading or transcribing again. **Delete** a video from the library, with confirmation.
- **Library search** by title or channel, newest first.
- **Reading preferences**: font size (3 steps) and theme (system, light, dark), remembered between visits.
- **Keyboard shortcuts**: `Cmd+K` search the Library, `Cmd+Shift+C` copy Markdown, `Esc` close lightbox/dialogs, `[` / `]` show or hide the Library rail, `?` show all shortcuts.
- **Visuals-only articles**: when a video has no speech (for example music only), the Job writes the article from the Frames alone without pausing, and the article shows a banner explaining there was no speech.
- **Clear error states**, each with a plain explanation and a next step: invalid URL; private, age-restricted, region-locked, members-only or deleted video; live stream still in progress; download blocked by YouTube; no Anthropic credentials (shows the setup command); AI refused or failed mid-article (partial article kept, with Regenerate); network offline.
- **Accessibility**: full keyboard navigation, visible focus rings, screen-reader labels, live announcements of pipeline progress, and reduced-motion support.

## Design

The design is made in Claude Design. The current one is the redesign canvas: design a new feature or screen there first, then build it.

| Design | Link | What it holds |
|---|---|---|
| Redesign canvas (current) | https://claude.ai/artifact/4J92q2kHDQjwbjaou2jgrB | Every screen and state in light and dark, 375 px mobile versions, the Continue reading card stack and the logo |
| Design system (replaced) | https://claude.ai/artifact/QMF3DCP3EE8oWMgifcBe3x | The first design's tokens, components and specimen article |
| UI/UX canvas (replaced) | https://claude.ai/artifact/VbY4BAmTpYF6xj9n8ND9Ev | The first design's screens, error states, user flow and motion notes |

- **Look**: a highlighter accent (`#E4FF3D`, always under ink-coloured text) on plain white or near-black (`#0E0E10`) surfaces. Geist for UI, Newsreader for reading (19 px / 32 px line height, 680 px measure), Geist Mono for code and timestamps. Body text contrast is 16.4:1 light and 13.3:1 dark.
- **Tokens**: plain CSS variables, light on `:root`, dark under `[data-theme="dark"]` and `@media (prefers-color-scheme: dark) :root:not([data-theme="light"])`, so the system / light / dark preference works without extra code.
- **In the app**: the tokens and shared controls live in `frontend/src/styles/app.css`, and the font files in `frontend/public/fonts/`.
- **Prompts used for the first design**: `prompts/1-design-system.md`, `prompts/2-ui-ux.md`, and `prompts/3-ui-ux-fixes.md` (prose spacing, error card, thumbnail play icon, separator, step card layout, 720p details). A last small round fixed the remaining 1080p labels and the code block line styling.

## Performance and cost (1-hour video, estimates)

| Step | Time | Cost |
|---|---|---|
| Download | ~10-30 s | Free |
| Transcription (M4) | ~3-6 min | Free |
| Frames | ~30 s (alongside transcription) | Free |
| Article writing | ~2-4 min | ~$0.30-0.80 (transcript + up to 60 Frames + long output) |

## Requirements

- macOS on Apple Silicon (M4), with `ffmpeg` (already installed via Homebrew) and `uv`
- Bun (already installed), only for developing and building the frontend
- An Anthropic API account: `ant auth login`, or an `ANTHROPIC_API_KEY` from the Claude Console (separate from a claude.ai subscription)
- About 1.5 GB disk space for the Whisper model (downloaded once)

## Known limits

- Local only. A public website would hit YouTube blocking downloads from cloud servers.
- Whisper accuracy drops with loud background music or many people talking over each other.
- Downloading from YouTube is against YouTube's terms of service. This is a personal tool and is not meant to be a public service.
