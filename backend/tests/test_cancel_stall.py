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
    """Downloads as the fake does, after hanging silently until released."""

    def __init__(self) -> None:
        self.release = threading.Event()

    def download(self, video_id: str, dest_dir: Path, progress: Progress) -> Path:
        self.release.wait(10)
        return super().download(video_id, dest_dir, lambda _: None)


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

    # A new Job can start straight away.
    assert client.post("/api/jobs", json={"videoId": STALLED, "action": "resume"}).status_code == 202
    assert wait_for(client, lambda j: j["status"] != "running")["status"] == "done"
