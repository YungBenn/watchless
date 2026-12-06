"""Rough time and cost of processing a long Video, shown before the user submits."""

from typing import Any

LONG_VIDEO_SECONDS = 3 * 3600

# ponytail: back-of-envelope constants, not measured. Ticket 13 can tune them against real runs.
TRANSCRIBE_SPEED = 25  # Whisper on Apple Silicon, times realtime
DOWNLOAD_MINUTES = 5
WRITE_TOKENS_PER_SECOND = 60
FRAME_TOKENS = 150 * 1400  # the frame cap, at roughly 1.4K tokens per image
TRANSCRIPT_TOKENS_PER_MINUTE = 170
ARTICLE_TOKENS_PER_MINUTE = 250
USD_PER_MILLION_INPUT, USD_PER_MILLION_OUTPUT = 5, 25


def long_video_estimate(duration: float) -> dict[str, Any] | None:
    """Minutes and dollars for a Video over 3 hours, None for a shorter one."""
    if duration <= LONG_VIDEO_SECONDS:
        return None
    minutes = duration / 60
    read = minutes * TRANSCRIPT_TOKENS_PER_MINUTE + FRAME_TOKENS
    written = minutes * ARTICLE_TOKENS_PER_MINUTE
    work = DOWNLOAD_MINUTES + minutes / TRANSCRIBE_SPEED + written / WRITE_TOKENS_PER_SECOND / 60
    return {
        "minutes": round(work / 5) * 5,
        "costUsd": round((read * USD_PER_MILLION_INPUT + written * USD_PER_MILLION_OUTPUT) / 1e6, 2),
    }
