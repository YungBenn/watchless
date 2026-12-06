"""Video source: metadata and the downloaded file for a video id (outside boundary)."""

import shutil
import time
from collections.abc import Callable
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Protocol, cast

from watchless.errors import WatchlessError

Progress = Callable[[float], None]

FIXTURES = Path(__file__).parent / "fixtures"
FIXTURE_VIDEO = FIXTURES / "video.mp4"
BUSY_ID = "busyvideo01"
"""The fake serves busy.mp4 for this id: 90 cuts in 108 s, more Frames than the cap allows."""

# What the user is told when a Video can't be processed: code -> (HTTP status, plain explanation).
VIDEO_ERRORS = {
    "private": (422, "This video is private. Only its owner can watch it, so Watchless can't read it."),
    "age_restricted": (422, "This video is age-restricted, and YouTube only lets signed-in adults watch it."),
    "region_locked": (422, "This video isn't available in your country."),
    "members_only": (422, "This video is for channel members only."),
    "deleted": (422, "This video has been deleted or is no longer available."),
    "live": (422, "This live stream is still in progress. Try again after it ends."),
    "blocked": (502, "YouTube blocked the request. Wait a few minutes and try again, or update yt-dlp."),
    "network": (502, "Watchless can't reach YouTube. Check your internet connection and try again."),
}


def video_error(code: str) -> WatchlessError:
    status, message = VIDEO_ERRORS[code]
    return WatchlessError(code, message, status)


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


class VideoSource(Protocol):
    def metadata(self, video_id: str) -> Metadata:
        """Fails with a typed WatchlessError (see VIDEO_ERRORS) when the Video can't be processed."""
        ...

    def download(self, video_id: str, dest_dir: Path, progress: Progress) -> Path:
        """Downloads a 720p file with audio into dest_dir and returns its path."""
        ...


FAKE_THUMBNAIL = (
    "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 9'%3E"
    "%3Crect width='16' height='9' fill='%23b23b08'/%3E%3C/svg%3E"
)

# Fake video ids that stand for each case a test needs. Every other id is the plain fixture video.
FAKE_FAILURES = {
    "private_vid": "private",
    "age_limited": "age_restricted",
    "region_lock": "region_locked",
    "members_vid": "members_only",
    "deleted_vid": "deleted",
    "blocked_vid": "blocked",
    "offline_vid": "network",
    "live_stream": "live",
}
FAKE_DURATIONS = {"long_4_hour": 4 * 3600, "exactly_3_h": 3 * 3600, BUSY_ID: 108}


class FakeVideoSource:
    """Every video id is the committed fixture video, except the ids above."""

    def metadata(self, video_id: str) -> Metadata:
        if video_id in FAKE_FAILURES:
            raise video_error(FAKE_FAILURES[video_id])
        return Metadata(
            id=video_id,
            title="How scene changes become Frames",
            channel="Watchless Fixtures",
            description="A six second fixture: ember, ink and paper.",
            duration=FAKE_DURATIONS.get(video_id, 6),
            thumbnail=FAKE_THUMBNAIL,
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


def classify(message: str) -> str:
    """Maps a yt-dlp error message to one of VIDEO_ERRORS."""
    text = message.lower()
    for code, needles in (
        ("private", ("private video",)),
        ("age_restricted", ("confirm your age", "age-restricted", "inappropriate for some users")),
        ("region_locked", ("in your country", "geo restrict", "not made this video available")),
        ("members_only", ("members-only", "join this channel", "members only")),
        ("blocked", ("not a bot", "http error 403", "http error 429")),
        ("network", ("unable to download", "urlopen error", "timed out", "name resolution", "offline")),
    ):
        if any(n in text for n in needles):
            return code
    return "deleted"  # "unavailable", "removed", "terminated" and anything unrecognised


class RealVideoSource:
    """yt-dlp. Metadata lands in ticket 02, the download in ticket 03."""

    def metadata(self, video_id: str) -> Metadata:
        import yt_dlp
        from yt_dlp.utils import DownloadError

        try:
            params: Any = {"quiet": True, "no_warnings": True, "skip_download": True, "noplaylist": True}
            with yt_dlp.YoutubeDL(params) as ydl:
                info: dict[str, Any] = ydl.extract_info(  # pyright: ignore[reportAssignmentType]
                    f"https://www.youtube.com/watch?v={video_id}", download=False
                )
        except DownloadError as exc:
            raise video_error(classify(str(exc))) from exc
        if info.get("live_status") in ("is_live", "is_upcoming"):
            raise video_error("live")
        return Metadata(
            id=video_id,
            title=info.get("title") or video_id,
            channel=info.get("channel") or info.get("uploader") or "",
            description=info.get("description") or "",
            duration=float(info.get("duration") or 0),
            thumbnail=info.get("thumbnail") or "",
            chapters=[
                Chapter(c["title"], float(c["start_time"]))
                for c in cast(list[dict[str, Any]], info.get("chapters") or [])
            ],
        )

    def download(self, video_id: str, dest_dir: Path, progress: Progress) -> Path:
        raise NotImplementedError("The yt-dlp download is not built yet")
