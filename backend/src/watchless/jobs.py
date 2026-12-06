"""Job runner: owns the single active Job and tells every subscriber what happens."""

import asyncio
import shutil
from collections.abc import AsyncIterator, Callable
from dataclasses import asdict, dataclass, field
from pathlib import Path
from typing import Any

from watchless.adapters import Adapters
from watchless.errors import WatchlessError
from watchless.frames import Frame, extract_frames
from watchless.library import Library
from watchless.video_source import Metadata

STAGES = ("download", "transcribe", "frames", "write")

Event = tuple[str, Any]


@dataclass
class Stage:
    name: str
    status: str = "waiting"  # waiting, running, done, failed
    progress: float = 0.0


@dataclass
class Job:
    video_id: str
    kind: str = "new"
    status: str = "running"  # running, done, failed
    stages: dict[str, Stage] = field(default_factory=lambda: {n: Stage(n) for n in STAGES})
    frames: list[Frame] = field(default_factory=list[Frame])
    no_speech: bool = False
    language: str | None = None
    article: str = ""
    error: dict[str, str] | None = None
    subscribers: list[asyncio.Queue[Event]] = field(default_factory=list[asyncio.Queue[Event]])

    def snapshot(self) -> dict[str, Any]:
        return {
            "videoId": self.video_id,
            "kind": self.kind,
            "status": self.status,
            "stages": [vars(s) for s in self.stages.values()],
            "frames": [asdict(f) for f in self.frames],
            "noSpeech": self.no_speech,
            "language": self.language,
            "article": self.article,
            "error": self.error,
        }


class JobRunner:
    """Holds no persistent state: the latest Job stays readable until the next one starts."""

    def __init__(self, library: Library, adapters: Adapters) -> None:
        self.library = library
        self.adapters = adapters
        self.job: Job | None = None
        self._task: asyncio.Task[None] | None = None

    def start(self, video_id: str) -> Job:
        if self.job and self.job.status == "running":
            raise WatchlessError("busy", "A video is already processing", 409)
        self.job = job = Job(video_id)
        self._task = asyncio.create_task(self._run(job))
        return job

    async def reset(self) -> None:
        """For tests: lets a running Job finish, then forgets it and empties the Library."""
        if self._task:
            await self._task
        self.job = self._task = None
        shutil.rmtree(self.library.root, ignore_errors=True)
        self.library.root.mkdir(parents=True)

    async def events(self, job: Job) -> AsyncIterator[Event]:
        """A snapshot first, so a reconnect catches up, then live events until the Job ends."""
        queue: asyncio.Queue[Event] = asyncio.Queue()
        job.subscribers.append(queue)
        try:
            yield "snapshot", job.snapshot()
            while job.status == "running" or not queue.empty():
                event = await queue.get()
                yield event
                if event[0] in ("done", "error"):
                    return
        finally:
            job.subscribers.remove(queue)

    async def _run(self, job: Job) -> None:
        a, lib, vid = self.adapters, self.library, job.video_id
        loop = asyncio.get_running_loop()
        current: list[str] = []

        def reporter(stage: str) -> Callable[[float], None]:
            """A progress callback that is safe to call from a worker thread."""

            def report(progress: float) -> None:
                loop.call_soon_threadsafe(self._progress, job, stage, progress)

            return report

        async def run_stage[T](stage: str, work: Callable[[], T]) -> T:
            current.append(stage)
            self._stage(job, stage, "running")
            result = await asyncio.to_thread(work)
            self._progress(job, stage, 1.0)
            self._stage(job, stage, "done")
            current.remove(stage)
            return result

        try:

            def download() -> tuple[Metadata, Path]:
                meta = a.video_source.metadata(vid)
                lib.save_meta(meta)
                return meta, a.video_source.download(vid, lib.entry(vid), reporter("download"))

            meta, video = await run_stage("download", download)
            transcript, frames = await asyncio.gather(
                run_stage("transcribe", lambda: a.transcriber.transcribe(video, reporter("transcribe"))),
                run_stage(
                    "frames",
                    lambda: extract_frames(video, lib.frames_dir(vid), meta.duration, reporter("frames")),
                ),
            )
            if transcript:
                job.language = transcript.language
                self._emit(job, "language", {"language": job.language})
            if transcript is None:
                job.no_speech = True
                self._emit(job, "no_speech", {})
            lib.save_transcript(vid, transcript)
            lib.save_frames(vid, frames)
            job.frames = frames
            self._emit(job, "frames", [asdict(f) for f in frames])
            lib.delete_video(vid)

            def write() -> None:
                stream = a.writer.write(
                    meta, transcript, frames, lib.frames_dir(vid), visuals_only=transcript is None
                )
                for chunk in stream:
                    loop.call_soon_threadsafe(self._article, job, chunk)

            await run_stage("write", write)
            lib.save_article(vid, job.article)
        except Exception as exc:
            code, message = (
                (exc.code, exc.message) if isinstance(exc, WatchlessError) else ("failed", str(exc))
            )
            stage = current[0] if current else "download"
            for name in current:
                job.stages[name].status = "failed"
            job.status = "failed"
            job.error = {"stage": stage, "code": code, "message": message}
            self._emit(job, "error", job.error)
            return
        job.status = "done"
        self._emit(job, "done", {"videoId": vid})

    def _stage(self, job: Job, stage: str, status: str) -> None:
        job.stages[stage].status = status
        self._emit(job, "stage", {"stage": stage, "status": status})

    def _progress(self, job: Job, stage: str, progress: float) -> None:
        progress = round(progress, 2)
        if progress != job.stages[stage].progress:
            job.stages[stage].progress = progress
            self._emit(job, "progress", {"stage": stage, "progress": progress})

    def _article(self, job: Job, chunk: str) -> None:
        job.article += chunk
        self._emit(job, "article", {"text": chunk})

    def _emit(self, job: Job, name: str, data: Any) -> None:
        for queue in job.subscribers:
            queue.put_nowait((name, data))
