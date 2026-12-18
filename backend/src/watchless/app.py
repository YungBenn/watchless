"""The single server: the HTTP API plus the built page."""

import asyncio
import re
from collections.abc import AsyncIterable
from pathlib import Path
from typing import Annotated, Any, Literal

from fastapi import Depends, FastAPI, Request
from fastapi.responses import FileResponse, JSONResponse
from fastapi.sse import EventSourceResponse, ServerSentEvent
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

from watchless.adapters import Adapters, select_adapters
from watchless.errors import WatchlessError
from watchless.estimate import long_video_estimate, write_cost
from watchless.jobs import Job, JobRunner
from watchless.library import Library
from watchless.video_ref import is_video_id, parse_video_id


class StartJob(BaseModel):
    """{url} for a new Video, or {videoId, action} for a Library entry."""

    url: str | None = None
    videoId: str | None = None
    action: Literal["resume", "regenerate"] | None = None


def create_app(library: Path, adapters: str | Adapters, static: Path | None = None) -> FastAPI:
    store = Library(library)
    runner = JobRunner(store, select_adapters(adapters) if isinstance(adapters, str) else adapters)
    app = FastAPI(title="Watchless")

    @app.exception_handler(WatchlessError)
    async def watchless_error(_: Request, exc: WatchlessError) -> JSONResponse:
        return JSONResponse({"error": {"code": exc.code, "message": exc.message}}, exc.status)

    def current_job() -> Job:
        if runner.job is None:
            raise WatchlessError("no_job", "No video is processing", 404)
        return runner.job

    @app.get("/api/health")
    async def health() -> dict[str, bool]:
        return {"anthropicCredentials": runner.adapters.writer.has_credentials()}

    @app.get("/api/preview")
    async def preview(url: str) -> dict[str, Any]:
        video_id = parse_video_id(url)
        if video_id is None:
            raise WatchlessError("invalid_url", "That isn't a YouTube link", 422)
        meta = await asyncio.to_thread(runner.adapters.video_source.metadata, video_id)
        return {
            "videoId": meta.id,
            "title": meta.title,
            "channel": meta.channel,
            "duration": meta.duration,
            "thumbnail": meta.thumbnail,
            "estimate": long_video_estimate(meta.duration),
            "library": (
                {"state": entry["state"], "nextStage": entry["nextStage"]}
                if (entry := store.describe(video_id))
                else None
            ),
        }

    def active(video_id: str) -> bool:
        return runner.running is not None and runner.running.video_id == video_id

    @app.get("/api/library")
    async def list_library(q: str = "") -> list[dict[str, Any]]:
        return [{**e, "active": active(e["videoId"])} for e in store.list(q)]

    @app.get("/api/library/{video_id}")
    async def get_entry(video_id: str) -> dict[str, Any]:
        entry = store.read(video_id) if is_video_id(video_id) else None
        if entry is None:
            raise WatchlessError("not_found", "That video isn't in the Library", 404)
        cost = write_cost(entry["duration"], len(entry["frames"]))
        return {**entry, "active": active(video_id), "regenerateCostUsd": cost}

    @app.delete("/api/library/{video_id}", status_code=204)
    async def delete_entry(video_id: str) -> None:
        if active(video_id):
            raise WatchlessError("busy", "This video is processing right now", 409)
        if runner.stopping(video_id):
            raise WatchlessError("stopping", "This video is still stopping. Try again in a moment.", 409)
        if not is_video_id(video_id) or not store.delete(video_id):
            raise WatchlessError("not_found", "That video isn't in the Library", 404)
        if runner.job and runner.job.video_id == video_id:
            runner.job = None  # the finished Job's Article is gone with its entry

    @app.post("/api/jobs", status_code=202)
    async def start_job(body: StartJob) -> dict[str, Any]:
        if body.action:
            if not (body.videoId and is_video_id(body.videoId)):
                raise WatchlessError("not_found", "That video isn't in the Library", 404)
            return runner.start(body.videoId, body.action).snapshot()
        video_id = parse_video_id(body.url or "")
        if video_id is None:
            raise WatchlessError("invalid_url", "That isn't a YouTube link", 422)
        return runner.start(video_id).snapshot()

    @app.delete("/api/jobs/current")
    async def cancel_job() -> dict[str, Any]:
        return (await runner.cancel()).snapshot()

    @app.get("/api/jobs/current")
    async def get_current_job() -> dict[str, Any] | None:
        return runner.job.snapshot() if runner.job else None

    @app.get("/api/jobs/current/events", response_class=EventSourceResponse)
    async def job_events(job: Annotated[Job, Depends(current_job)]) -> AsyncIterable[ServerSentEvent]:
        async for name, data in runner.events(job):
            yield ServerSentEvent(event=name, data=data)

    @app.get("/api/library/{video_id}/frames/{name}")
    async def frame_image(video_id: str, name: str) -> FileResponse:
        file = library / video_id / "frames" / name
        if not (is_video_id(video_id) and re.fullmatch(r"[0-9]{4}\.jpg", name) and file.is_file()):
            raise WatchlessError("not_found", "No such Frame", 404)
        return FileResponse(file, media_type="image/jpeg")

    if adapters == "fake":

        @app.post("/api/test/reset", status_code=204)
        async def reset() -> None:
            """Only with the fake adapters: a clean server for each E2E test."""
            await runner.reset()

    if static and static.is_dir():
        app.mount("/", StaticFiles(directory=static, html=True), name="page")
    return app
