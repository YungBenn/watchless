"""Partial and Visuals-only Articles: kept when writing stops partway, rewritten whole by Regenerate."""

from collections.abc import Generator
from pathlib import Path

import httpx
import pytest
from conftest import Server
from test_job_happy_path import read_events
from test_writing import article_chunks, run_job

from watchless.adapters import Adapters
from watchless.frames import Frame
from watchless.transcriber import FakeTranscriber, Transcript
from watchless.video_source import FakeVideoSource, Metadata
from watchless.writer import FAKE_ARTICLE, FakeWriter

OK = "okVideo0000"
FAILS = "writeFailed"


class Scripted(FakeWriter):
    """Behaves as the fake Writer would for the n-th id in the script, one id per write."""

    def __init__(self, script: list[str]) -> None:
        self.script = script

    def write(
        self,
        meta: Metadata,
        transcript: Transcript | None,
        frames: list[Frame],
        frames_dir: Path,
        visuals_only: bool,
    ) -> Generator[str]:
        meta.id = self.script.pop(0)
        return super().write(meta, transcript, frames, frames_dir, visuals_only)


@pytest.fixture
def adapters(request: pytest.FixtureRequest) -> Adapters:
    return Adapters(FakeVideoSource(), FakeTranscriber(), Scripted(list(request.param)))


def regenerate(client: httpx.Client, video_id: str) -> list[tuple[str, dict[str, str]]]:
    assert client.post("/api/jobs", json={"videoId": video_id, "action": "regenerate"}).status_code == 202
    return read_events(client)


@pytest.mark.parametrize("adapters", [[FAILS, OK]], indirect=True)
def test_failure_keeps_a_partial_article_and_regenerate_rewrites_it_whole(
    client: httpx.Client, server: Server
) -> None:
    video = "dQw4w9WgXcQ"
    events = run_job(client, video)
    assert events[-1][1]["code"] == "failed_partway"
    assert "Regenerate" in events[-1][1]["message"]
    partial = article_chunks(events)
    assert partial

    entry = client.get(f"/api/library/{video}").json()
    assert (entry["state"], entry["partial"], entry["nextStage"]) == ("partial", True, None)
    assert entry["article"] == partial
    assert client.get("/api/library").json()[0]["state"] == "partial"

    events = regenerate(client, video)
    assert events[-1][0] == "done"
    assert article_chunks(events) == FAKE_ARTICLE, "the whole Article is rewritten, not continued"
    entry = client.get(f"/api/library/{video}").json()
    assert (entry["state"], entry["partial"], entry["article"]) == ("complete", False, FAKE_ARTICLE)
    assert not (server.library / video / "article.partial.md").exists()


@pytest.mark.parametrize("adapters", [[OK, FAILS]], indirect=True)
def test_failed_regenerate_keeps_the_complete_article(client: httpx.Client) -> None:
    video = "dQw4w9WgXcQ"
    assert run_job(client, video)[-1][0] == "done"
    assert regenerate(client, video)[-1][0] == "error"
    entry = client.get(f"/api/library/{video}").json()
    assert (entry["state"], entry["article"]) == ("complete", FAKE_ARTICLE)


@pytest.mark.parametrize("adapters", [["writeRefuse"]], indirect=True)
def test_refusal_keeps_a_partial_article(client: httpx.Client) -> None:
    events = run_job(client, "writeRefuse")
    assert events[-1][1]["code"] == "refused"
    assert "Regenerate" in events[-1][1]["message"]
    assert client.get("/api/library/writeRefuse").json()["state"] == "partial"


@pytest.mark.parametrize("adapters", [["writeNoWifi"]], indirect=True)
def test_offline_while_writing_explains_and_keeps_the_partial(client: httpx.Client) -> None:
    events = run_job(client, "writeNoWifi")
    error = events[-1][1]
    assert (error["stage"], error["code"]) == ("write", "network")
    assert "internet connection" in error["message"]
    assert client.get("/api/library/writeNoWifi").json()["state"] == "partial"


@pytest.mark.parametrize("adapters", [[OK]], indirect=True)
def test_no_speech_writes_a_visuals_only_article_without_pausing(client: httpx.Client) -> None:
    events = run_job(client, "silent_vid1")
    names = [n for n, _ in events]
    assert "no_speech" in names
    assert events[-1][0] == "done"
    entry = client.get("/api/library/silent_vid1").json()
    assert (entry["state"], entry["visualsOnly"]) == ("complete", True)
