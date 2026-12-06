# 05: Real Article writing

**What to build:** The write Stage uses Claude Opus 5.5 to stream a complete, detailed Article that follows the rules: it keeps every point, example, number and name, uses the chapters for sections when present, is written in the language most of the Video is spoken in, uses `[m:ss]` / `[h:mm:ss]` timestamps and places `[[F<n>]]` Frame markers. If Anthropic credentials are missing, the page tells me with the setup command before I start.

**Blocked by:** 01 (Walking skeleton: paste a URL, get an Article)

**Status:** ready-for-agent

- [ ] The real Writer uses `claude-opus-5-5` via the Anthropic Python SDK with streaming, adaptive thinking, effort `high`, up to 128K output tokens and the server-side refusal fallback
- [ ] The prompt encodes every rule in the spec (no compressing, chapters, Article language, timestamp format, Frame markers)
- [ ] The Writer receives metadata, the Transcript, Frames with timestamps and indexes, and the visuals-only flag
- [ ] `GET /api/health` reports missing credentials and the page shows the setup command
- [ ] Refusal, failure partway and missing credentials surface as typed errors in the Job's events
- [ ] The fake Writer supports a canned Article, a refusal and a failure partway
