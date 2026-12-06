# 06: Frames in the Article

**What to build:** Important Frames appear inline where the Article discusses them, and clicking one opens a lightbox I can page through with left/right and close with `Esc`. Long Videos get proportionally more Frames.

**Blocked by:** 01 (Walking skeleton: paste a URL, get an Article)

**Status:** ready-for-agent

- [x] The Frame cap is max(60, 1 per minute of video), never more than 150, thinned evenly when exceeded
- [x] A minimum gap is kept between Frames; Frames are 1024 px wide JPEG
- [x] Frame images are served from the Library entry
- [x] `[[F<n>]]` in the Article renders as the matching Frame image, including during streaming
- [x] The lightbox navigates all inline Frames with left/right and closes with `Esc`
- [x] The cap and rendering are covered through the API and Playwright
