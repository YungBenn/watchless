# 01: Walking skeleton: paste a URL, get an Article

**What to build:** I start the app with one command, open it at localhost, paste a YouTube URL and watch a Job run through the download, transcribe, frames and write Stages. The Article streams into the page as rendered Markdown and is saved as a Library entry. The outside boundaries (Video source, Transcriber, Writer) run as fakes chosen by one setting at server start. Frames are extracted for real with ffmpeg from the fixture video. This ticket also sets up the test harness every later ticket uses: API tests against the fake-backed server, plus Playwright against the built page served by that server. Styling starts from the approved design system tokens and fonts.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [x] One command starts a single server, with no Bun or Node needed at runtime, that serves both the API and the built page
- [x] Development mode runs the Vite dev server with hot reload, proxying `/api` to the backend
- [x] Fake Video source, Transcriber and Writer exist and are selected by one setting at server start, with no mocking inside modules
- [x] A tiny fixture video is committed for tests, and ffmpeg extracts real Frames from it
- [x] `POST /api/jobs` with `{url}` starts a Job, `GET /api/jobs/current` returns its snapshot and `GET /api/jobs/current/events` streams Stage changes, progress, Article text chunks and completion
- [x] Stages run as download, then transcribe and frames in parallel, then write
- [x] The Library entry for the Video holds metadata, Transcript, Frames and Article on disk, keyed by video id
- [x] The page shows the four Stages with progress and the Article streaming in, rendered with `marked` and sanitized with `DOMPurify`
- [x] The design system's tokens CSS and fonts are used, light and dark
- [x] An API test and a Playwright test cover the happy path end to end
