# 14: Match the approved UI/UX canvas

**What to build:** the app follows the approved UI/UX canvas (https://claude.ai/artifact/VbY4BAmTpYF6xj9n8ND9Ev) at every width, light and dark. Found during the Ship review: the app differs from the canvas well beyond 375 px.

**Blocked by:** a decision from the user: follow the canvas in full, or accept the current layout.

**Status:** ready-for-human

Differences found:
- Home: "Runs on this Mac" badge, subtitle, full-width Read it button on mobile, paste button, 01/02/03 step cards, privacy line.
- Mobile top bar: hamburger and keyboard button, no size/theme controls.
- Processing: video card, time left and elapsed, an "In parallel" group for transcribe and frames.
- Sidebar: "Library / Newest first" header, progress on the running row, "42%" pill when collapsed, "Claude connected" footer, per-row menu.

- [ ] User decides: full canvas or current layout
- [ ] If full canvas: every screen and state matches the canvas at 375 and 1280, light and dark (needs time-left and credential-status data)
