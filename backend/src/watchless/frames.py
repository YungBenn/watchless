"""Frame extractor: a JPEG at each scene change, always run for real with ffmpeg."""

import math
import re
import shutil
import subprocess
import tempfile
from dataclasses import dataclass
from pathlib import Path

from watchless.video_source import Progress

SCENE_THRESHOLD = 0.3
MIN_GAP = 1.0
"""Seconds between two Frames at the least."""
WIDTH = 1024


@dataclass
class Frame:
    index: int
    """1-based, as in the Article's [[F<n>]] markers."""
    file: str
    time: float


def frame_cap(duration: float) -> int:
    """max(60, 1 per minute of video), never more than 150."""
    return min(150, max(60, math.ceil(duration / 60)))


def thin(count: int, cap: int) -> list[int]:
    """The 0-based positions to keep out of count, spread evenly, first and last included."""
    if count <= cap:
        return list(range(count))
    return [round(i * (count - 1) / (cap - 1)) for i in range(cap)]


def extract_frames(video: Path, out_dir: Path, duration: float, progress: Progress) -> list[Frame]:
    shutil.rmtree(out_dir, ignore_errors=True)  # a stopped earlier run may have left Frames
    out_dir.mkdir(parents=True)
    cmd = [
        "ffmpeg", "-hide_banner", "-nostats", "-y",
        "-hwaccel", "videotoolbox",
        "-i", str(video),
        "-vf", f"select='eq(n,0)+gt(scene,{SCENE_THRESHOLD})*gte(t-prev_selected_t,{MIN_GAP})',showinfo,scale={WIDTH}:-2",
        "-fps_mode", "vfr", "-q:v", "3",
        "-progress", "pipe:1",
        str(out_dir / "%04d.jpg"),
    ]  # fmt: skip
    with tempfile.TemporaryFile() as log:
        proc = subprocess.Popen(cmd, stdout=subprocess.PIPE, stderr=log, text=True)
        assert proc.stdout
        try:
            for line in proc.stdout:
                key, _, value = line.strip().partition("=")
                if key == "out_time_us" and value.isdigit() and duration > 0:
                    progress(min(1.0, int(value) / 1e6 / duration))
        except BaseException:  # progress raises when the Job is cancelled: ffmpeg stops with it
            proc.kill()
            proc.wait()
            raise
        if proc.wait() != 0:
            log.seek(0)
            raise RuntimeError(f"ffmpeg failed: {log.read()[-2000:].decode(errors='replace')}")
        log.seek(0)
        times = [float(t) for t in re.findall(rb"pts_time:([\d.]+)", log.read())]
    keep = thin(len(times), frame_cap(duration))
    kept = set(keep)
    for i in range(len(times)):
        if i not in kept:
            (out_dir / f"{i + 1:04d}.jpg").unlink()
    for new, old in enumerate(keep, 1):  # new <= old + 1, so renaming in order never overwrites a kept file
        if new != old + 1:
            (out_dir / f"{old + 1:04d}.jpg").rename(out_dir / f"{new:04d}.jpg")
    progress(1.0)
    return [Frame(index=i, file=f"{i:04d}.jpg", time=round(times[old], 3)) for i, old in enumerate(keep, 1)]
