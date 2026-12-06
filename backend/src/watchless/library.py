"""Library store: one folder per Video, keyed by video id. Disk is the only truth."""

import json
import shutil
from dataclasses import asdict
from pathlib import Path
from typing import Any

from watchless.frames import Frame
from watchless.transcriber import Segment, Transcript
from watchless.video_source import Chapter, Metadata
from watchless.writer import language_line, split_language

STAGES = ("download", "transcribe", "frames", "write")
ARTICLE = "article.md"
PARTIAL = "article.partial.md"


class Library:
    def __init__(self, root: Path) -> None:
        self.root = root

    def entry(self, video_id: str) -> Path:
        path = self.root / video_id
        path.mkdir(parents=True, exist_ok=True)
        return path

    def frames_dir(self, video_id: str) -> Path:
        return self.entry(video_id) / "frames"

    def download_dir(self, video_id: str) -> Path:
        """An empty folder to download into: whatever an earlier, stopped download left is dropped."""
        folder = self.entry(video_id) / "download"
        shutil.rmtree(folder, ignore_errors=True)
        folder.mkdir()
        return folder

    def keep_video(self, video_id: str, downloaded: Path) -> Path:
        """Moves a finished download into the entry: only a whole video is ever kept there."""
        video = downloaded.replace(self.entry(video_id) / f"video{downloaded.suffix}")
        shutil.rmtree(self.entry(video_id) / "download", ignore_errors=True)
        return video

    def video(self, video_id: str) -> Path | None:
        return next((self.root / video_id).glob("video.*"), None)

    def finished(self, video_id: str) -> set[str]:
        """The Stages whose output is on disk."""
        folder = self.root / video_id
        done = {
            s
            for s, f in (
                ("transcribe", "transcript.json"),
                ("frames", "frames.json"),
            )
            if (folder / f).is_file()
        }
        if self._article_file(video_id):
            done.add("write")
        if self.video(video_id) or {"transcribe", "frames"} <= done:
            done.add("download")
        return done

    def load_meta(self, video_id: str) -> Metadata:
        data: dict[str, Any] = json.loads((self.root / video_id / "meta.json").read_text(encoding="utf-8"))
        meta = Metadata(**data)
        meta.chapters = [Chapter(**c) for c in data["chapters"]]
        return meta

    def load_transcript(self, video_id: str) -> Transcript | None:
        """None when the Video has no speech."""
        data = json.loads((self.root / video_id / "transcript.json").read_text(encoding="utf-8"))
        segments = [Segment(**s) for s in data["segments"]]
        return Transcript(data["language"], segments) if segments else None

    def load_frames(self, video_id: str) -> list[Frame]:
        return [
            Frame(**f) for f in json.loads((self.root / video_id / "frames.json").read_text(encoding="utf-8"))
        ]

    def save_meta(self, meta: Metadata) -> None:
        self._write(meta.id, "meta.json", json.dumps(asdict(meta), indent=2))

    def save_transcript(self, video_id: str, transcript: Transcript | None) -> None:
        data: dict[str, Any] = asdict(transcript) if transcript else {"language": None, "segments": []}
        self._write(video_id, "transcript.json", json.dumps(data, indent=2, ensure_ascii=False))

    def save_frames(self, video_id: str, frames: list[Frame]) -> None:
        self._write(video_id, "frames.json", json.dumps([asdict(f) for f in frames], indent=2))

    def save_article(self, video_id: str, text: str, language: str | None, partial: bool = False) -> None:
        """A Partial Article has its own file, so each save is one atomic write and a stop at any
        point leaves the entry labelled by what is on disk. A whole Article wins over a partial one."""
        self._write(video_id, PARTIAL if partial else ARTICLE, language_line(language) + text)
        if not partial:
            (self.root / video_id / PARTIAL).unlink(missing_ok=True)

    def _article_file(self, video_id: str) -> Path | None:
        folder = self.root / video_id
        return next((f for f in (folder / ARTICLE, folder / PARTIAL) if f.is_file()), None)

    def article(self, video_id: str) -> str:
        return self._article(video_id)[1]

    def _article(self, video_id: str) -> tuple[str | None, str]:
        """The Article language and text."""
        file = self._article_file(video_id)
        return split_language(file.read_text(encoding="utf-8")) if file else (None, "")

    def describe(self, video_id: str) -> dict[str, Any] | None:
        """Metadata plus state for one entry, or None when the Library has no such entry."""
        meta_file = self.root / video_id / "meta.json"
        if not meta_file.is_file():
            return None
        meta = json.loads(meta_file.read_text(encoding="utf-8"))
        done = self.finished(video_id)
        state = "incomplete"
        if "write" in done:
            state = "complete" if (self.root / video_id / ARTICLE).is_file() else "partial"
        return {
            "videoId": video_id,
            "title": meta["title"],
            "channel": meta["channel"],
            "duration": meta["duration"],
            "thumbnail": meta["thumbnail"],
            "state": state,
            "nextStage": next((s for s in STAGES if s not in done), None),
            "_added": meta_file.stat().st_mtime_ns,
        }

    def list(self, q: str = "") -> list[dict[str, Any]]:
        """Entries newest first, filtered by title or channel."""
        found = [s for d in self.root.glob("*") if d.is_dir() and (s := self.describe(d.name))]
        needle = q.strip().casefold()
        found = [s for s in found if needle in f"{s['title']}\n{s['channel']}".casefold()]
        found.sort(key=lambda s: s["_added"], reverse=True)
        return [{k: v for k, v in s.items() if k != "_added"} for s in found]

    def read(self, video_id: str) -> dict[str, Any] | None:
        entry = self.describe(video_id)
        if entry is None:
            return None
        del entry["_added"]
        folder = self.root / video_id
        frames = folder / "frames.json"
        transcript = folder / "transcript.json"
        language, article = self._article(video_id)
        return {
            **entry,
            "article": article,
            "language": language,
            "frames": json.loads(frames.read_text(encoding="utf-8")) if frames.is_file() else [],
            "partial": entry["state"] == "partial",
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
