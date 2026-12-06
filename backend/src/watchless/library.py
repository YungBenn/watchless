"""Library store: one folder per Video, keyed by video id. Disk is the only truth."""

import json
from dataclasses import asdict
from pathlib import Path
from typing import Any

from watchless.frames import Frame
from watchless.transcriber import Transcript
from watchless.video_source import Metadata


class Library:
    def __init__(self, root: Path) -> None:
        self.root = root

    def entry(self, video_id: str) -> Path:
        path = self.root / video_id
        path.mkdir(parents=True, exist_ok=True)
        return path

    def frames_dir(self, video_id: str) -> Path:
        return self.entry(video_id) / "frames"

    def save_meta(self, meta: Metadata) -> None:
        self._write(meta.id, "meta.json", json.dumps(asdict(meta), indent=2))

    def save_transcript(self, video_id: str, transcript: Transcript | None) -> None:
        data: dict[str, Any] = asdict(transcript) if transcript else {"language": None, "segments": []}
        self._write(video_id, "transcript.json", json.dumps(data, indent=2, ensure_ascii=False))

    def save_frames(self, video_id: str, frames: list[Frame]) -> None:
        self._write(video_id, "frames.json", json.dumps([asdict(f) for f in frames], indent=2))

    def save_article(self, video_id: str, text: str) -> None:
        self._write(video_id, "article.md", text)

    def delete_video(self, video_id: str) -> None:
        for video in self.entry(video_id).glob("video.*"):
            video.unlink()

    def _write(self, video_id: str, name: str, text: str) -> None:
        """Writes atomically, so a stop mid-write never leaves a half file."""
        target = self.entry(video_id) / name
        tmp = target.with_name(f".{name}.tmp")
        tmp.write_text(text, encoding="utf-8")
        tmp.replace(target)
