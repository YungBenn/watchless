# 03: Real download

**What to build:** Submitting a real Video downloads it with `yt-dlp` at 720p with audio, and the download Stage shows real progress. When YouTube blocks the download or the network drops, I get a plain explanation and a next step.

**Blocked by:** 02 (Video preview)

**Status:** ready-for-agent

- [x] The real Video source downloads a single 720p file with audio and reports progress
- [x] Metadata collected includes title, channel, description, chapters and duration
- [x] A blocked download shows a plain explanation with a next step
- [x] A network failure during download shows a plain explanation with a next step
- [x] Both error paths are covered through the API and Playwright with the fake Video source
