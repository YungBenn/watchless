# 12: Preferences, shortcuts and accessibility

**What to build:** I can pick system, light or dark theme and one of three reading font sizes, and both are remembered. Keyboard shortcuts cover the main actions, with a `?` sheet listing them. The whole app works from the keyboard and with a screen reader, respects reduced motion and lays out correctly at 375 px wide.

**Blocked by:** 06 (Frames in the Article), 07 (Reading view), 08 (Library sidebar)

**Status:** ready-for-agent

- [x] Theme (system, light, dark) and font size (3 steps) persist between visits
- [x] `Cmd+K` focuses the URL input or Library search, `[` / `]` toggle the sidebar, `Esc` closes the lightbox and dialogs, `?` shows the shortcut sheet
- [x] Every control is reachable by keyboard with a visible focus ring and has a screen-reader label
- [x] Animations are reduced under `prefers-reduced-motion`
- [ ] The layout matches the approved 375 px designs
- [x] Covered through Playwright
