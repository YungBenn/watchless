# Decisions

- A change in part of the screen gives a new Frame, measured against how much the shot moves anyway - in an app or on slides with a fixed layout most of the picture never changes, so whole recordings gave one Frame (2026-12-27)
- The Writer has no minimum number of Frames, only the task to weigh each one - a quota would bring back pictures that add nothing (2026-12-27)
- A Frame is taken when its picture is complete, not at the scene change - slides and boards often cut in empty and fill up later, so the first moment was the worst one (2026-12-27)
- Pictures are compared as 96x54 edge maps held in plain integers, with no image library - fast enough for hours of Video without a new dependency (2026-12-27)
- A swipe in either direction on the Continue stack brings up the next card; only ← goes back - the stack is a deck, as in both reference recordings, and the arrow buttons never push a card over the link form (2026-12-22)
- The Continue stack's motion is CSS only (`translate` and `rotate` on top of the fan's `transform`), with no motion library - it can be interrupted, and the global reduced-motion rule covers it (2026-12-22)
- The Continue stack settles in 440 ms on `--ease` without a bounce - nothing else in the interface overshoots (2026-12-22)
- Dialogs, sheets, the search and the Frame viewer close on a click or tap outside; for a question that means Cancel - what people expect, and nothing is ever confirmed that way (2026-12-22)
- The Frame viewer is a native scroll-snap strip opened with a view transition, with no gallery library - swiping, trackpads and interruption come from the browser, and without support it just opens (2026-12-22)
- Closing the Frame viewer returns to the Frame last seen, not the one first opened - the reader ends up at the text about it (2026-12-22)
- A Frame marker may carry a caption, `[[F3: caption]]`, stored in article.md - an image is clear on its own, and Articles with plain `[[F3]]` markers still open (2026-12-27)
