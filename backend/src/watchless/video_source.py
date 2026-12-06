"""Video source: metadata and the downloaded file for a video id (outside boundary)."""

import shutil
import time
from collections.abc import Callable
from dataclasses import dataclass, field
from pathlib import Path
from typing import Protocol

Progress = Callable[[float], None]

FIXTURES = Path(__file__).parent / "fixtures"
FIXTURE_VIDEO = FIXTURES / "video.mp4"
BUSY_ID = "busyvideo01"
"""The fake serves busy.mp4 for this id: 90 cuts in 108 s, more Frames than the cap allows."""


@dataclass
class Chapter:
    title: str
    start: float


@dataclass
class Metadata:
    id: str
    title: str
    channel: str
    description: str
    duration: float
    thumbnail: str
    chapters: list[Chapter] = field(default_factory=list[Chapter])
    is_live: bool = False


class VideoSource(Protocol):
    def metadata(self, video_id: str) -> Metadata: ...

    def download(self, video_id: str, dest_dir: Path, progress: Progress) -> Path:
        """Downloads a 720p file with audio into dest_dir and returns its path."""
        ...


class FakeVideoSource:
    """Every video id is the committed fixture video."""

    def metadata(self, video_id: str) -> Metadata:
        return Metadata(
            id=video_id,
            title="How scene changes become Frames",
            channel="Watchless Fixtures",
            description="A six second fixture: ember, ink and paper.",
            duration=108 if video_id == BUSY_ID else 6,
            thumbnail=f"https://i.ytimg.com/vi/{video_id}/hqdefault.jpg",
        )

    def download(self, video_id: str, dest_dir: Path, progress: Progress) -> Path:
        for step in range(1, 6):
            time.sleep(0.05)
            progress(step / 5)
        return Path(
            shutil.copy(
                FIXTURES / "busy.mp4" if video_id == BUSY_ID else FIXTURE_VIDEO, dest_dir / "video.mp4"
            )
        )


class RealVideoSource:
    """yt-dlp. Lands in tickets 02 and 03."""

    def metadata(self, video_id: str) -> Metadata:
        raise NotImplementedError("The yt-dlp Video source is not built yet")

    def download(self, video_id: str, dest_dir: Path, progress: Progress) -> Path:
        raise NotImplementedError("The yt-dlp Video source is not built yet")
