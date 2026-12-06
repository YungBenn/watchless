"""Transcriber: a video file's audio as timestamped segments (outside boundary)."""

import time
from dataclasses import dataclass
from pathlib import Path
from typing import Protocol

from watchless.video_source import Progress


@dataclass
class Segment:
    start: float
    end: float
    text: str


@dataclass
class Transcript:
    language: str
    """Whisper's guess, only a transcription hint."""
    segments: list[Segment]


class Transcriber(Protocol):
    def transcribe(self, video: Path, progress: Progress) -> Transcript | None:
        """Returns None when the Video has no speech."""
        ...


class FakeTranscriber:
    def transcribe(self, video: Path, progress: Progress) -> Transcript | None:
        for step in range(1, 6):
            time.sleep(0.08)
            progress(step / 5)
        return Transcript(
            language="en",
            segments=[
                Segment(0, 2, "Every video starts on an ember slide."),
                Segment(2, 4, "Then the picture cuts to ink."),
                Segment(4, 6, "And it ends on paper."),
            ],
        )


class RealTranscriber:
    """mlx-whisper. Lands in ticket 04."""

    def transcribe(self, video: Path, progress: Progress) -> Transcript | None:
        raise NotImplementedError("The mlx-whisper Transcriber is not built yet")
