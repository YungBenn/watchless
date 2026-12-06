"""Transcriber: a video file's audio as timestamped segments (outside boundary)."""

import sys
import time
from dataclasses import dataclass
from pathlib import Path
from types import SimpleNamespace
from typing import Any, Protocol, cast
from unittest import mock

import tqdm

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


CANNED_TRANSCRIPT = Transcript(
    language="en",
    segments=[
        Segment(0, 2, "Every video starts on an ember slide."),
        Segment(2, 4, "Then the picture cuts to ink."),
        Segment(4, 6, "And it ends on paper."),
    ],
)


class FakeTranscriber:
    """Returns a canned Transcript, or no speech when built with `transcript=None`."""

    def __init__(self, transcript: Transcript | None = CANNED_TRANSCRIPT) -> None:
        self.transcript = transcript

    def transcribe(self, video: Path, progress: Progress) -> Transcript | None:
        for step in range(1, 6):
            time.sleep(0.08)
            progress(step / 5)
        # The fixture video is copied per entry, so the entry's folder name is the video id.
        return None if video.parent.name.startswith("silent") else self.transcript


MODEL = "mlx-community/whisper-large-v3-turbo"

# Whisper's own no_speech_prob stays near 0 on silence and tones (it hallucinates "Thank you." or a
# stray word), so no speech is judged from the output: drop low-confidence segments, and call a
# Video with under a few words in total speechless. ponytail: a VAD pass if music-only Videos still leak.
MIN_LOGPROB = -1.0
MIN_WORDS = 3


class RealTranscriber:
    """mlx-whisper with whisper-large-v3-turbo. The model downloads on first use."""

    def transcribe(self, video: Path, progress: Progress) -> Transcript | None:
        import mlx_whisper  # pyright: ignore[reportMissingTypeStubs]  # heavy import, and unneeded with the fake adapters

        # mlx-whisper has no progress hook: it drives a tqdm bar over audio frames, so swap in one
        # that reports. ponytail: relies on mlx_whisper.transcribe's `tqdm.tqdm`, recheck on upgrades.
        class Bar(tqdm.tqdm):  # pyright: ignore[reportMissingTypeArgument]
            def update(self, n: float | None = 1) -> bool | None:
                shown = super().update(n)
                if self.total:
                    progress(min(self.n / self.total, 1.0))
                return shown

        module = sys.modules["mlx_whisper.transcribe"]
        with mock.patch.object(module, "tqdm", SimpleNamespace(tqdm=Bar)):
            result = cast(
                dict[str, Any],
                mlx_whisper.transcribe(  # pyright: ignore[reportUnknownMemberType]
                    str(video),
                    path_or_hf_repo=MODEL,
                    verbose=False,
                    condition_on_previous_text=False,
                ),
            )
        segments = [
            Segment(float(s["start"]), float(s["end"]), s["text"].strip())
            for s in result["segments"]
            if s["text"].strip() and s["avg_logprob"] > MIN_LOGPROB
        ]
        if sum(len(s.text.split()) for s in segments) < MIN_WORDS:
            return None
        return Transcript(language=str(result["language"]), segments=segments)
