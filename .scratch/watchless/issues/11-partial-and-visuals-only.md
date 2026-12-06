# 11: Partial and Visuals-only Articles

**What to build:** If Claude refuses or fails partway, I keep the Partial Article, clearly marked as cut off, with a Regenerate button. A Video with no speech gets a Visuals-only Article written automatically from the Frames, with a banner explaining there was no speech. Losing the network shows a plain explanation.

**Blocked by:** 09 (Job lifecycle)

**Status:** ready-for-agent

- [ ] A refusal or failure partway leaves a readable Partial Article with a cut-off banner and Regenerate
- [ ] Regenerate rewrites the whole Article, never continues the partial one
- [ ] No speech makes the Job write a Visuals-only Article without pausing, with a banner
- [ ] The network-offline state shows a plain explanation and next step
- [ ] Every error state shows what happened and what to do next
- [ ] Covered through the API and Playwright with the fake Writer and Transcriber
