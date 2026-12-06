# 03: Real download

**What to build:** Submitting a real Video downloads it with `yt-dlp` at 720p with audio, and the download Stage shows real progress. When YouTube blocks the download or the network drops, I get a plain explanation and a next step.

**Blocked by:** 02 (Video preview)

**Status:** ready-for-agent

- [ ] The real Video source downloads a single 720p file with audio and reports progress
- [ ] Metadata collected includes title, channel, description, chapters and duration
- [ ] A blocked download shows a plain explanation with a next step
- [ ] A network failure during download shows a plain explanation with a next step
- [ ] Both error paths are covered through the API and Playwright with the fake Video source
