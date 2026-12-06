"""Library store: one folder per Video, keyed by video id. Disk is the only truth."""

import json
import shutil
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

    def summary(self, video_id: str) -> dict[str, Any] | None:
        """Metadata plus state for one entry, or None when the Library has no such entry."""
        meta_file = self.root / video_id / "meta.json"
        if not meta_file.is_file():
            return None
        meta = json.loads(meta_file.read_text(encoding="utf-8"))
        state = "complete" if (self.root / video_id / "article.md").is_file() else "incomplete"
        return {
            "videoId": video_id,
            "title": meta["title"],
            "channel": meta["channel"],
            "duration": meta["duration"],
            "thumbnail": meta["thumbnail"],
            "state": state,
            "_added": meta_file.stat().st_mtime_ns,
        }

    def list(self, q: str = "") -> list[dict[str, Any]]:
        """Entries newest first, filtered by title or channel."""
        found = [s for d in self.root.glob("*") if d.is_dir() and (s := self.summary(d.name))]
        needle = q.strip().casefold()
        found = [s for s in found if needle in f"{s['title']}\n{s['channel']}".casefold()]
        found.sort(key=lambda s: s["_added"], reverse=True)
        return [{k: v for k, v in s.items() if k != "_added"} for s in found]

    def read(self, video_id: str) -> dict[str, Any] | None:
        entry = self.summary(video_id)
        if entry is None:
            return None
        del entry["_added"]
        folder = self.root / video_id
        article = folder / "article.md"
        frames = folder / "frames.json"
        transcript = folder / "transcript.json"
        return {
            **entry,
            "article": article.read_text(encoding="utf-8") if article.is_file() else "",
            "frames": json.loads(frames.read_text(encoding="utf-8")) if frames.is_file() else [],
            # ponytail: no Partial Article marker exists yet, ticket 11 sets it.
            "partial": False,
            "visualsOnly": transcript.is_file()
            and not json.loads(transcript.read_text(encoding="utf-8"))["segments"],
        }

    def delete(self, video_id: str) -> bool:
        if not (self.root / video_id / "meta.json").is_file():
            return False
        shutil.rmtree(self.root / video_id)
        return True

    def delete_video(self, video_id: str) -> None:
        for video in self.entry(video_id).glob("video.*"):
            video.unlink()

    def _write(self, video_id: str, name: str, text: str) -> None:
        """Writes atomically, so a stop mid-write never leaves a half file."""
        target = self.entry(video_id) / name
        tmp = target.with_name(f".{name}.tmp")
        tmp.write_text(text, encoding="utf-8")
        tmp.replace(target)
