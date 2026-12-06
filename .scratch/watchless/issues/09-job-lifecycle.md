# 09: Job lifecycle

**What to build:** Only one Job runs at a time, and I can cancel it after confirming without losing the Stages it finished. Each Library entry shows whether it's incomplete, partial or complete. I can Resume an incomplete entry from its first unfinished Stage, or Regenerate a partial or complete one; the old Article stays until the new one succeeds. If the server stops mid-Job, the entry comes back in its true state.

**Blocked by:** 08 (Library sidebar)

**Status:** ready-for-agent

- [ ] Starting any Job (new, Resume or Regenerate) while one is active returns `409` and the page shows "A video is already processing"
- [ ] `DELETE /api/jobs/current` cancels after a confirmation in the page, keeping finished Stage output
- [ ] The entry state (incomplete, partial, complete) and next unfinished Stage come from disk, and show as badges in the sidebar
- [ ] Resume skips Stages whose output already exists
- [ ] Regenerate runs only the write Stage, writes to a temporary Article and replaces the old one only on success
- [ ] A failed or cancelled Regenerate leaves the old Article in place
- [ ] The downloaded video file is deleted once both transcribe and frames are done, and kept until then
- [ ] Deleting the entry with the active Job returns `409` and the Delete button is disabled
- [ ] The preview offers Resume or Regenerate depending on the entry state
- [ ] After a simulated server restart mid-Job, the entry reports the correct state
- [ ] Covered through the API and Playwright
