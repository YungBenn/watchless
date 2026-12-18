"""Rough time and cost of processing a Video, shown before the user starts a Job."""

from typing import Any

LONG_VIDEO_SECONDS = 3 * 3600

# ponytail: back-of-envelope constants, not measured. Ticket 13 can tune them against real runs.
TRANSCRIBE_SPEED = 25  # Whisper on Apple Silicon, times realtime
DOWNLOAD_MINUTES = 5
WRITE_TOKENS_PER_SECOND = 60
MAX_FRAMES = 150
TOKENS_PER_FRAME = 1400
TRANSCRIPT_TOKENS_PER_MINUTE = 170
ARTICLE_TOKENS_PER_MINUTE = 250
USD_PER_MILLION_INPUT, USD_PER_MILLION_OUTPUT = 5, 25


def write_cost(duration: float, frames: int) -> float:
    """Dollars for writing one Article, which is all a Regenerate pays for."""
    minutes = duration / 60
    read = minutes * TRANSCRIPT_TOKENS_PER_MINUTE + frames * TOKENS_PER_FRAME
    written = minutes * ARTICLE_TOKENS_PER_MINUTE
    return round((read * USD_PER_MILLION_INPUT + written * USD_PER_MILLION_OUTPUT) / 1e6, 2)


def long_video_estimate(duration: float) -> dict[str, Any] | None:
    """Minutes and dollars for a Video over 3 hours, None for a shorter one."""
    if duration <= LONG_VIDEO_SECONDS:
        return None
    minutes = duration / 60
    written = minutes * ARTICLE_TOKENS_PER_MINUTE
    work = DOWNLOAD_MINUTES + minutes / TRANSCRIBE_SPEED + written / WRITE_TOKENS_PER_SECOND / 60
    return {
        "minutes": round(work / 5) * 5,
        "costUsd": write_cost(duration, MAX_FRAMES),
    }
