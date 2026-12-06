# Watchless

Paste a YouTube link, get a complete, detailed Article about the Video. See `IDEA.md` for the plan and `GLOSSARY.md` for the vocabulary.

## Commands

Needs macOS on Apple Silicon with `uv`, `ffmpeg` and Bun (Bun only to build the page).

| Command | What it does |
|---|---|
| `make install` | Installs backend (`uv sync`) and frontend (`bun install`) dependencies. |
| `make run` | Builds the page if it is out of date, then starts the single server at http://127.0.0.1:8765. It serves the API and the built page; neither Bun nor Node runs. |
| `make dev` | Starts the backend plus the Vite dev server with hot reload (it prints its URL). Vite proxies `/api` to the backend. |
| `make gate` | The full check every change must pass: backend format, lint (ruff), typecheck (pyright) and tests (pytest), frontend typecheck (svelte-check), lint (eslint) and build, then Playwright against the built page served by the fake-backed server on a free port. |

Settings, read once when the server starts:

- `ADAPTERS=fake` (`WATCHLESS_ADAPTERS`) uses the fake Video source, Transcriber and Writer instead of `yt-dlp`, Whisper and Claude, for example `make run ADAPTERS=fake`. Frames are always extracted for real with ffmpeg.
- `PORT=8800` (`WATCHLESS_PORT`) changes the port, default 8765.
- `WATCHLESS_LIBRARY` moves the Library, default `library/` in the repo.

Writing the Article needs Anthropic API credentials: run `ant auth login`, or set `ANTHROPIC_API_KEY` before `make run`. The page shows these commands when credentials are missing. To send requests through a proxy such as 9router, copy `.env.example` to `.env` (gitignored) and fill it in; `make run` and `make dev` load it.

The fake Writer streams a canned Article. Video id `writeRefuse` makes it refuse partway and `writeFailed` makes it fail partway, `writeNoWifi` loses the network partway, ids starting with `flaky` fail partway only the first time, ids starting with `silent` have no speech, and ids starting with `slow` stream slowly enough to cancel; `WATCHLESS_FAKE_CREDENTIALS=missing` makes the credentials missing.

Tests run the real server with the fake adapters: `backend/tests` goes through the HTTP API and the event stream, `frontend/e2e` drives the page with Playwright. The fixture video the fakes return is `backend/src/watchless/fixtures/video.mp4`.

Every E2E test starts from a clean server, so specs run in any order. Specs import `test` and `expect` from `frontend/e2e/fixtures.ts`, not from `@playwright/test` (eslint rejects that import in specs). Its auto fixture calls `POST /api/test/reset` on both test servers before each test: the server lets a running Job finish, forgets it and empties the Library. The reset endpoint exists only with `WATCHLESS_ADAPTERS=fake`. `fixtures.ts` also exports `noKeysURL`, the second server without Anthropic credentials.

The gate never loads the Whisper model. `cd backend && uv run pytest -m real` runs the opt-in real-model check (downloads `whisper-large-v3-turbo` on first use, needs the Apple GPU).
