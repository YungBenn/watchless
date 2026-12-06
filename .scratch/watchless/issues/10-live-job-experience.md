# 10: Live Job experience

**What to build:** While a Job runs, streaming never fights my reading: the view follows new text until I scroll up, then offers "Jump to latest". The table of contents builds itself as headings arrive. I can leave and come back, refresh the page and reconnect, and see progress in the sidebar and the browser tab title. Screen readers hear the progress.

**Blocked by:** 07 (Reading view), 08 (Library sidebar)

**Status:** ready-for-agent

- [x] The view follows new text, stops following when I scroll up and shows "Jump to latest"
- [x] The table of contents updates as headings stream in
- [x] The tab title shows progress, for example "Transcribing 42% · Watchless"
- [x] Refreshing the page reconnects to the active Job and catches up from the snapshot
- [x] The sidebar shows the active Job's live status from any view
- [x] Pipeline progress is announced through a live region
- [x] Covered through Playwright
