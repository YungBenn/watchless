"""Frame extractor: a JPEG at each scene change, always run for real with ffmpeg."""

import re
import subprocess
import tempfile
from dataclasses import dataclass
from pathlib import Path

from watchless.video_source import Progress

SCENE_THRESHOLD = 0.3
WIDTH = 1024


@dataclass
class Frame:
    index: int
    """1-based, as in the Article's [[F<n>]] markers."""
    file: str
    time: float


def extract_frames(video: Path, out_dir: Path, duration: float, progress: Progress) -> list[Frame]:
    # ponytail: no minimum gap or Frame cap yet; ticket 06 adds both.
    out_dir.mkdir(parents=True, exist_ok=True)
    cmd = [
        "ffmpeg", "-hide_banner", "-nostats", "-y",
        "-hwaccel", "videotoolbox",
        "-i", str(video),
        "-vf", f"select='eq(n,0)+gt(scene,{SCENE_THRESHOLD})',showinfo,scale={WIDTH}:-2",
        "-fps_mode", "vfr", "-q:v", "3",
        "-progress", "pipe:1",
        str(out_dir / "%04d.jpg"),
    ]  # fmt: skip
    with tempfile.TemporaryFile() as log:
        proc = subprocess.Popen(cmd, stdout=subprocess.PIPE, stderr=log, text=True)
        assert proc.stdout
        for line in proc.stdout:
            key, _, value = line.strip().partition("=")
            if key == "out_time_us" and value.isdigit() and duration > 0:
                progress(min(1.0, int(value) / 1e6 / duration))
        if proc.wait() != 0:
            log.seek(0)
            raise RuntimeError(f"ffmpeg failed: {log.read()[-2000:].decode(errors='replace')}")
        log.seek(0)
        times = [float(t) for t in re.findall(rb"pts_time:([\d.]+)", log.read())]
    progress(1.0)
    return [Frame(index=i, file=f"{i:04d}.jpg", time=round(t, 3)) for i, t in enumerate(times, 1)]
