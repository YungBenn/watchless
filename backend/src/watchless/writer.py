"""Writer: streams the Article for a Video (outside boundary)."""

import re
import time
from collections.abc import Iterator
from typing import Protocol

from watchless.frames import Frame
from watchless.transcriber import Transcript
from watchless.video_source import Metadata


class Writer(Protocol):
    def write(
        self,
        meta: Metadata,
        transcript: Transcript | None,
        frames: list[Frame],
        visuals_only: bool,
    ) -> Iterator[str]:
        """Yields Article Markdown in chunks as it is written."""
        ...


FAKE_ARTICLE = """# How scene changes become Frames

The video walks through three scenes, each held for two seconds, to show how a change in the picture becomes a Frame.

## The ember slide [0:00]

Every video starts on an ember slide [0:00]. It fills the whole picture with **one warm colour**, so the first Frame is easy to spot.

[[F1]]

## The cut to ink [0:02]

Then the picture cuts to ink [0:02]. The change is large enough that scene detection keeps it:

- the colour flips from ember to near-black
- nothing else moves

[[F2]]

## Ending on paper [0:04]

And it ends on paper [0:04], the third and last Frame.

[[F3]]

> Don't watch it. Read it.
"""


class FakeWriter:
    def write(
        self,
        meta: Metadata,
        transcript: Transcript | None,
        frames: list[Frame],
        visuals_only: bool,
    ) -> Iterator[str]:
        for chunk in re.findall(r"\S+\s*", FAKE_ARTICLE):
            time.sleep(0.01)
            yield chunk


class RealWriter:
    """Claude Opus 5.5. Lands in ticket 05."""

    def write(
        self,
        meta: Metadata,
        transcript: Transcript | None,
        frames: list[Frame],
        visuals_only: bool,
    ) -> Iterator[str]:
        raise NotImplementedError("The Claude Writer is not built yet")
