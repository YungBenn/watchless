# 02: Video preview

**What to build:** When I paste a link, Watchless recognises every YouTube URL form and immediately shows a preview card with thumbnail, title, channel and duration, using real `yt-dlp` metadata (no download). Bad links and Videos that can't be processed get an inline error before I submit. Videos over 3 hours show the estimated time and cost, and I can still go ahead.

**Blocked by:** 01 (Walking skeleton: paste a URL, get an Article)

**Status:** ready-for-agent

- [x] `youtube.com/watch`, `youtu.be`, Shorts, and links with timestamps or playlist parameters all resolve to the same video id
- [x] Non-YouTube or malformed links show an inline invalid-URL error
- [x] `Cmd+V` anywhere on the page fills the input and triggers the preview
- [x] `GET /api/preview?url=` returns video id, title, channel, duration and thumbnail via the Video source
- [x] The real Video source fetches metadata with `yt-dlp`; the fake supports each case for tests
- [x] Private, age-restricted, region-locked, members-only and deleted Videos show a plain inline explanation
- [x] A live stream still in progress is refused with an explanation
- [x] Videos over 3 hours show estimated processing time and cost, and can still be submitted
- [x] Each case is covered through the API and Playwright with the fake Video source
