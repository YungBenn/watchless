"""Cancel returns promptly even when a boundary stalls without reporting progress."""

import threading
import time
from collections.abc import Iterator
from pathlib import Path

import httpx
import pytest
from conftest import Server
from test_job_lifecycle import entry, stage, wait_for

from watchless import jobs
from watchless.adapters import Adapters
from watchless.transcriber import FakeTranscriber
from watchless.video_source import FakeVideoSource, Progress
from watchless.writer import FakeWriter

STALLED = "stalled_vid"


class StallingSource(FakeVideoSource):
    """Downloads as the fake does, after hanging silently until released when the video is STALLED."""

    def __init__(self) -> None:
        self.release = threading.Event()

    def download(self, video_id: str, dest_dir: Path, progress: Progress) -> Path:
        if video_id != STALLED:
            return super().download(video_id, dest_dir, progress)
        self.release.wait(10)
        return super().download(video_id, dest_dir, lambda _: None)


def resume_once_stopped(client: httpx.Client) -> httpx.Response:
    """Resumes STALLED, retrying while its released worker is still ending (409 stopping)."""
    deadline = time.monotonic() + 5
    while (
        resumed := client.post("/api/jobs", json={"videoId": STALLED, "action": "resume"})
    ).status_code == 409 and time.monotonic() < deadline:
        time.sleep(0.05)
    return resumed


@pytest.fixture
def source() -> StallingSource:
    return StallingSource()


@pytest.fixture
def adapters(source: StallingSource, monkeypatch: pytest.MonkeyPatch) -> Iterator[Adapters]:
    monkeypatch.setattr(jobs, "CANCEL_WAIT", 0.3)
    yield Adapters(source, FakeTranscriber(), FakeWriter())
    source.release.set()


def test_cancel_does_not_wait_for_a_stalled_stage(
    client: httpx.Client, server: Server, source: StallingSource
) -> None:
    assert client.post("/api/jobs", json={"url": f"https://youtu.be/{STALLED}"}).status_code == 202
    wait_for(client, lambda j: stage(j, "download") == "running")

    began = time.monotonic()
    cancelled = client.delete("/api/jobs/current")
    assert cancelled.status_code == 200
    assert time.monotonic() - began < 2
    assert cancelled.json()["status"] == "cancelled"
    assert stage(cancelled.json(), "download") == "waiting"

    # The stalled download finishes late: it must not change the Job or the Library entry.
    source.release.set()
    time.sleep(0.6)
    job = client.get("/api/jobs/current").json()
    assert (job["status"], stage(job, "download")) == ("cancelled", "waiting")
    assert not list((server.library / STALLED).glob("video.*"))
    assert entry(client, STALLED)["nextStage"] == "download"

    # A new Job can start once the stalled worker has ended.
    assert resume_once_stopped(client).status_code == 202
    assert wait_for(client, lambda j: j["status"] != "running")["status"] == "done"


def test_the_video_waits_for_its_stalled_worker_before_a_new_job(
    client: httpx.Client, source: StallingSource
) -> None:
    # A new Job would reuse the entry's download and frames folders the stalled worker still writes.
    assert client.post("/api/jobs", json={"url": f"https://youtu.be/{STALLED}"}).status_code == 202
    wait_for(client, lambda j: stage(j, "download") == "running")
    assert client.delete("/api/jobs/current").json()["status"] == "cancelled"

    resumed = client.post("/api/jobs", json={"videoId": STALLED, "action": "resume"})
    assert resumed.status_code == 409
    assert resumed.json()["error"]["code"] == "stopping"
    assert client.delete(f"/api/library/{STALLED}").status_code == 409

    # Other videos are not held up.
    assert client.post("/api/jobs", json={"url": "https://youtu.be/other_video"}).status_code == 202
    assert wait_for(client, lambda j: j["status"] != "running")["status"] == "done"

    source.release.set()
    assert resume_once_stopped(client).status_code == 202
    assert wait_for(client, lambda j: j["status"] != "running")["status"] == "done"
