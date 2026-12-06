"""Job runner: owns the single active Job and tells every subscriber what happens."""

import asyncio
import shutil
import threading
from collections.abc import AsyncIterator, Callable
from contextlib import closing
from dataclasses import asdict, dataclass, field
from pathlib import Path
from typing import Any, Literal, cast

from watchless.adapters import Adapters
from watchless.errors import WatchlessError
from watchless.frames import Frame, extract_frames
from watchless.library import STAGES, Library
from watchless.transcriber import Transcript

Event = tuple[str, Any]
StageStatus = Literal["waiting", "running", "done", "failed"]
JobStatus = Literal["running", "done", "failed", "cancelled"]
JobKind = Literal["new", "resume", "regenerate"]


@dataclass
class Stage:
    name: str
    status: StageStatus = "waiting"
    progress: float = 0.0


@dataclass
class Job:
    video_id: str
    kind: JobKind = "new"
    status: JobStatus = "running"
    stages: dict[str, Stage] = field(default_factory=lambda: {n: Stage(n) for n in STAGES})
    frames: list[Frame] = field(default_factory=list[Frame])
    no_speech: bool = False
    language: str | None = None
    article: str = ""
    error: dict[str, str] | None = None
    stop: threading.Event = field(default_factory=threading.Event)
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


class Cancelled(Exception):
    """Raised inside a Stage's worker thread once its Job is cancelled."""


class JobRunner:
    """Holds no persistent state: the latest Job stays readable until the next one starts."""

    def __init__(self, library: Library, adapters: Adapters) -> None:
        self.library = library
        self.adapters = adapters
        self.job: Job | None = None
        self._task: asyncio.Task[None] | None = None

    @property
    def running(self) -> Job | None:
        return self.job if self.job and self.job.status == "running" else None

    def start(self, video_id: str, kind: JobKind = "new") -> Job:
        """kind is new, resume (an incomplete entry) or regenerate (a partial or complete entry)."""
        if self.running:
            raise WatchlessError("busy", "A video is already processing", 409)
        entry = self.library.describe(video_id)
        if entry is None and kind != "new":
            raise WatchlessError("not_found", "That video isn't in the Library", 404)
        state: str | None = entry["state"] if entry else None
        before = self.library.article(video_id)
        if kind == "new" and state:
            raise WatchlessError("in_library", "This video is already in the Library", 409)
        if kind == "resume" and state != "incomplete":
            raise WatchlessError(
                "not_incomplete", "This video already has an Article. Regenerate it instead.", 409
            )
        if kind == "regenerate" and state == "incomplete":
            raise WatchlessError("incomplete", "This video has no Article yet. Resume it instead.", 409)

        skip = set(STAGES[:3]) if kind == "regenerate" else self.library.finished(video_id)
        self.job = job = Job(video_id, kind)
        for name in skip & set(STAGES[:3]):
            job.stages[name] = Stage(name, "done", 1.0)
        self._task = asyncio.create_task(self._run(job, state, before))
        return job

    async def cancel(self) -> Job:
        """Stops the active Job at its next progress report, and returns once it has stopped."""
        job, task = self.running, self._task
        if job is None or task is None:
            raise WatchlessError("no_job", "No video is processing", 404)
        job.stop.set()
        await asyncio.shield(task)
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
                if event[0] in ("done", "error", "cancelled"):
                    return
        finally:
            job.subscribers.remove(queue)

    async def _run(self, job: Job, state: str | None, before: str) -> None:
        a, lib, vid = self.adapters, self.library, job.video_id
        loop = asyncio.get_running_loop()
        failed: list[str] = []

        def check() -> None:
            if job.stop.is_set():
                raise Cancelled

        def reporter(stage: str) -> Callable[[float], None]:
            """A progress callback, safe to call from a worker thread, that stops a cancelled Job."""

            def report(progress: float) -> None:
                check()
                loop.call_soon_threadsafe(self._progress, job, stage, progress)

            return report

        async def run_stage[T](stage: str, work: Callable[[], T], load: Callable[[], T]) -> T:
            """Runs the Stage, or loads its output when an earlier Job finished it."""
            if job.stages[stage].status == "done":
                return load()
            self._stage(job, stage, "running")
            try:
                # The work saves its output, so it is on disk the moment the Stage is done.
                result = await asyncio.to_thread(work)
            except BaseException:
                failed.append(stage)
                raise
            self._progress(job, stage, 1.0)
            self._stage(job, stage, "done")
            return result

        def download() -> Path:
            lib.save_meta(a.video_source.metadata(vid))
            downloaded = a.video_source.download(vid, lib.download_dir(vid), reporter("download"))
            return lib.keep_video(vid, downloaded)

        def transcribe() -> Transcript | None:
            transcript = a.transcriber.transcribe(video, reporter("transcribe"))
            lib.save_transcript(vid, transcript)
            return transcript

        def frames() -> list[Frame]:
            found = extract_frames(video, lib.frames_dir(vid), meta.duration, reporter("frames"))
            lib.save_frames(vid, found)
            return found

        def write() -> None:
            stream = a.writer.write(
                meta, transcript, found, lib.frames_dir(vid), visuals_only=transcript is None
            )
            with closing(stream):
                for chunk in stream:
                    check()
                    if chunk:
                        loop.call_soon_threadsafe(self._article, job, chunk)

        def keep_partial() -> None:
            """Writing stopped partway: keep what was written, unless the Library holds more."""
            if "write" in failed and state != "complete" and len(job.article) > len(before):
                lib.save_article(vid, job.article, partial=True)

        try:
            video = await run_stage("download", download, lambda: lib.video(vid) or Path())
            meta = lib.load_meta(vid)
            # Both run to the end even when one fails, so no worker thread outlives its Job.
            results = await asyncio.gather(
                run_stage("transcribe", transcribe, lambda: lib.load_transcript(vid)),
                run_stage("frames", frames, lambda: lib.load_frames(vid)),
                return_exceptions=True,
            )
            for result in results:
                if isinstance(result, BaseException):
                    raise result
            transcript = cast(Transcript | None, results[0])
            found = cast(list[Frame], results[1])
            if transcript:
                job.language = transcript.language
                self._emit(job, "language", {"language": job.language})
            if transcript is None:
                job.no_speech = True
                self._emit(job, "no_speech", {})
            job.frames = found
            self._emit(job, "frames", [asdict(f) for f in found])
            lib.delete_video(vid)
            await run_stage("write", write, lambda: None)
            # The old Article is replaced in one step, and only once the new one is whole.
            lib.save_article(vid, job.article)
        except asyncio.CancelledError:
            job.stop.set()  # the server is stopping: the worker threads stop with it
            keep_partial()
            raise
        except Exception as exc:
            cancelled = job.stop.is_set()
            for name in failed:
                job.stages[name].status = "waiting" if cancelled else "failed"
            if cancelled:
                job.status = "cancelled"
                self._emit(job, "cancelled", {"videoId": vid})
                return
            code, message = (
                (exc.code, exc.message) if isinstance(exc, WatchlessError) else ("failed", str(exc))
            )
            keep_partial()
            job.status = "failed"
            job.error = {"stage": failed[0] if failed else "download", "code": code, "message": message}
            self._emit(job, "error", job.error)
            return
        job.status = "done"
        self._emit(job, "done", {"videoId": vid})

    def _stage(self, job: Job, stage: str, status: StageStatus) -> None:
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
