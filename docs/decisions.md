# Decisions

- A swipe in either direction on the Continue stack brings up the next card; only ← goes back - the stack is a deck, as in both reference recordings, and the arrow buttons never push a card over the link form (2026-12-22)
- The Continue stack's motion is CSS only (`translate` and `rotate` on top of the fan's `transform`), with no motion library - it can be interrupted, and the global reduced-motion rule covers it (2026-12-22)
- The Continue stack settles in 440 ms on `--ease` without a bounce - nothing else in the interface overshoots (2026-12-22)
