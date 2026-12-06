# 08: Library sidebar

**What to build:** A sidebar lists every Library entry newest first. I can search by title or channel, open a complete Article instantly and delete an entry after confirming. Previewing a Video that's already in the Library offers "Open article" instead of processing it again.

**Blocked by:** 01 (Walking skeleton: paste a URL, get an Article)

**Status:** ready-for-agent

- [x] `GET /api/library?q=` lists entries newest first, filtered by title or channel
- [x] `GET /api/library/{videoId}` returns metadata, Article, Frame list and flags
- [x] `DELETE /api/library/{videoId}` deletes an entry after a confirmation dialog in the page
- [x] Opening a complete entry shows its Article without running a Job
- [x] The preview shows "Open article" for a Video already in the Library
- [x] Covered through the API and Playwright
