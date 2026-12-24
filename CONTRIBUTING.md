# Contributing to Watchless

Thanks for your interest. Bug reports, ideas and pull requests are all welcome.

## Before you start

- For anything bigger than a small fix, open an issue first so we can agree on the approach.
- Watchless is a local, single-user tool. Features that need a hosted server, accounts or a database are out of scope.
- Read [`GLOSSARY.md`](GLOSSARY.md). Code, UI and docs use its terms (Video, Transcript, Frame, Article, Job, Stage, Resume, Regenerate, Library entry) and avoid the listed alternatives.

## Setup

You need macOS on Apple Silicon with [`uv`](https://docs.astral.sh/uv/), [`ffmpeg`](https://ffmpeg.org/) and [Bun](https://bun.sh/).

```sh
make install                                   # backend and frontend dependencies
(cd frontend && bunx playwright install chromium)
make dev ADAPTERS=fake                         # hot reload, no YouTube, Whisper or Claude needed
```

`ADAPTERS=fake` swaps the three outside services (YouTube, Whisper, Claude) for fakes, so you can work on almost everything without downloads or API costs. Frames are still extracted for real with ffmpeg, from the fixture video `backend/src/watchless/fixtures/video.mp4`.

The fake Writer streams a canned Article. Some Video ids trigger a specific case:

| Video id | What happens |
|---|---|
| `writeRefuse` | Claude refuses partway. |
| `writeFailed` | Writing fails partway. |
| `writeNoWifi` | The network drops partway. |
| starts with `flaky` | Writing fails partway, but only the first time. |
| starts with `silent` | The Video has no speech. |
| starts with `slow` | The Article streams slowly enough to cancel. |

`WATCHLESS_FAKE_CREDENTIALS=missing` makes the Anthropic credentials missing.

## Making a change

1. Branch from `main`.
2. Add or update tests. Tests only check behaviour through the running app:
   - backend behaviour through the HTTP API and the event stream, in `backend/tests`;
   - UI behaviour with Playwright, in `frontend/e2e`.
3. Run the full check. It must pass before a pull request is merged:

   ```sh
   make gate
   ```

   It runs ruff (format and lint), pyright, pytest, svelte-check, eslint, the build and the Playwright tests. CI runs the same checks, but only the backend tests run on macOS there, so run `make gate` on your Mac before you push.
4. Keep changes focused: one concern per pull request, matching the existing style.

### How the tests work

Tests run the real server with the fake adapters. `backend/tests` goes through the HTTP API and the event stream; `frontend/e2e` drives the built page with Playwright.

Every E2E test starts from a clean server, so specs run in any order. Specs import `test` and `expect` from `frontend/e2e/fixtures.ts`, not from `@playwright/test` (eslint rejects that import in specs). Its auto fixture calls `POST /api/test/reset` on both test servers before each test: the server lets a running Job finish, forgets it and empties the Library. The reset endpoint exists only with `WATCHLESS_ADAPTERS=fake`. `fixtures.ts` also exports `noKeysURL`, the second server without Anthropic credentials.

The gate never loads the Whisper model. `cd backend && uv run pytest -m real` runs the opt-in real-model check (downloads `whisper-large-v3-turbo` on first use, needs the Apple GPU).

## Commit messages

Use [Conventional Commits](https://www.conventionalcommits.org/): `feat: ...`, `fix: ...`, `docs: ...`, `refactor: ...`, `test: ...`, `chore: ...`, `ci: ...`. Write the summary in the imperative mood, at most 72 characters.

## Reporting bugs

Open an issue with the bug report template. Include the YouTube link if you can share it, what you expected, what happened, and the server log from the terminal running `make run`.

Security problems go through [SECURITY.md](SECURITY.md), not public issues.

## Code of conduct

This project follows the [Contributor Covenant](CODE_OF_CONDUCT.md). By taking part you agree to follow it.
