"""One Job at a time, cancel, Resume, Regenerate, and the entry state on disk."""

import threading
import time
from collections.abc import Callable
from pathlib import Path
from typing import Any

import httpx
from conftest import Server, serve
from test_job_happy_path import read_events

A = "aaaaaaaaaaa"
SLOW = "slow_writer"  # the fake Writer takes several seconds for ids starting with "slow"
BUSY = "A video is already processing"


def start(client: httpx.Client, **body: str) -> httpx.Response:
    if "url" not in body and "action" not in body:
        body = {"url": f"https://youtu.be/{body['videoId']}"}
    return client.post("/api/jobs", json=body)


def wait_for(client: httpx.Client, ready: Callable[[dict[str, Any]], bool]) -> dict[str, Any]:
    for _ in range(600):
        job = client.get("/api/jobs/current").json()
        if job and ready(job):
            return job
        time.sleep(0.02)
    raise AssertionError("the Job never got there")


def stage(job: dict[str, Any], name: str) -> str:
    return next(s["status"] for s in job["stages"] if s["name"] == name)


def finished(job: dict[str, Any]) -> bool:
    return job["status"] != "running"


def entry(client: httpx.Client, video_id: str) -> dict[str, Any]:
    return next(e for e in client.get("/api/library").json() if e["videoId"] == video_id)


def cancel_while_writing(client: httpx.Client, video_id: str, **body: str) -> None:
    assert start(client, videoId=video_id, **body).status_code == 202
    wait_for(client, lambda j: stage(j, "write") == "running")
    cancelled = client.delete("/api/jobs/current")
    assert cancelled.status_code == 200
    assert cancelled.json()["status"] == "cancelled"


def test_every_kind_of_job_is_refused_while_one_is_active(client: httpx.Client) -> None:
    assert start(client, videoId=A).status_code == 202
    wait_for(client, finished)
    assert start(client, videoId=SLOW).status_code == 202
    for body in (
        {"url": "https://youtu.be/bbbbbbbbbbb"},
        {"videoId": A, "action": "regenerate"},
        {"videoId": SLOW, "action": "resume"},
    ):
        refused = client.post("/api/jobs", json=body)
        assert refused.status_code == 409
        assert refused.json()["error"]["message"] == BUSY
    client.delete("/api/jobs/current")


def test_cancel_keeps_finished_stages(client: httpx.Client, server: Server) -> None:
    cancel_while_writing(client, SLOW)

    folder = server.library / SLOW
    assert (folder / "transcript.json").is_file()
    assert (folder / "frames.json").is_file()
    assert not (folder / "article.md").exists()
    assert {"state": "incomplete", "nextStage": "write"}.items() <= entry(client, SLOW).items()
    assert client.get("/api/jobs/current").json()["status"] == "cancelled"
    assert client.delete("/api/jobs/current").status_code == 404


def test_cancel_is_announced_on_the_event_stream(client: httpx.Client) -> None:
    assert start(client, videoId=SLOW).status_code == 202
    wait_for(client, lambda j: stage(j, "write") == "running")
    # Cancelled from elsewhere while this client follows the stream.
    threading.Timer(0.3, lambda: httpx.delete(f"{client.base_url}/api/jobs/current")).start()
    events = read_events(client)
    assert events[-1] == ("cancelled", {"videoId": SLOW})


def test_video_is_kept_until_transcribe_and_frames_are_done(client: httpx.Client, server: Server) -> None:
    folder = server.library / A
    assert start(client, videoId=A).status_code == 202
    wait_for(client, lambda j: stage(j, "transcribe") == "running")
    assert list(folder.glob("video.*")), "the video stays while transcribe runs"
    client.delete("/api/jobs/current")
    assert list(folder.glob("video.*")), "a cancel before transcribe finished keeps the video"
    assert entry(client, A)["nextStage"] in ("transcribe", "frames")

    assert start(client, videoId=A, action="resume").status_code == 202
    wait_for(client, lambda j: stage(j, "write") != "waiting")
    assert not list(folder.glob("video.*")), "the video goes once Transcript and Frames exist"
    assert wait_for(client, finished)["status"] == "done"


def test_resume_skips_finished_stages(client: httpx.Client, server: Server) -> None:
    cancel_while_writing(client, SLOW)

    resumed = start(client, videoId=SLOW, action="resume")
    assert resumed.status_code == 202
    assert resumed.json()["kind"] == "resume"
    events = read_events(client)
    snapshot = events[0][1]
    assert [stage(snapshot, s) for s in ("download", "transcribe", "frames")] == ["done"] * 3
    assert {e["stage"] for name, e in events if name == "stage"} == {"write"}
    assert events[-1] == ("done", {"videoId": SLOW})
    assert entry(client, SLOW)["state"] == "complete"
    assert entry(client, SLOW)["nextStage"] is None
    assert client.get(f"/api/library/{SLOW}").json()["article"].startswith("# ")


def test_regenerate_runs_only_write_and_replaces_the_article_on_success(
    client: httpx.Client, server: Server
) -> None:
    assert start(client, videoId=A).status_code == 202
    wait_for(client, finished)
    article = server.library / A / "article.md"
    article.write_text("# The old Article\n")

    regenerated = start(client, videoId=A, action="regenerate")
    assert regenerated.status_code == 202
    assert regenerated.json()["kind"] == "regenerate"
    assert client.get(f"/api/library/{A}").json()["article"] == "# The old Article\n"
    assert [s["status"] for s in regenerated.json()["stages"]][:3] == ["done"] * 3
    events = read_events(client)
    assert {e["stage"] for name, e in events if name == "stage"} == {"write"}
    assert events[-1][0] == "done"
    assert client.get(f"/api/library/{A}").json()["article"].startswith("# How scene changes become Frames")
    assert entry(client, A)["state"] == "complete"


def test_failed_regenerate_keeps_the_old_article(client: httpx.Client, server: Server) -> None:
    assert start(client, videoId="writeFailed").status_code == 202
    wait_for(client, finished)
    article = server.library / "writeFailed" / "article.md"
    article.with_name("article.partial.md").unlink()
    article.write_text("# The old Article\n")  # the old Article was a whole one

    assert start(client, videoId="writeFailed", action="regenerate").status_code == 202
    assert read_events(client)[-1][0] == "error"
    assert article.read_text() == "# The old Article\n"
    assert entry(client, "writeFailed")["state"] == "complete"


def test_cancelled_regenerate_keeps_the_old_article(client: httpx.Client, server: Server) -> None:
    cancel_while_writing(client, SLOW)
    article = server.library / SLOW / "article.md"
    article.write_text("# The old Article\n")

    cancel_while_writing(client, SLOW, action="regenerate")
    assert article.read_text() == "# The old Article\n"
    assert entry(client, SLOW)["state"] == "complete"


def test_resume_and_regenerate_need_the_right_entry_state(client: httpx.Client) -> None:
    assert start(client, videoId=A, action="resume").status_code == 404
    assert start(client, videoId=A).status_code == 202
    wait_for(client, finished)

    resume = start(client, videoId=A, action="resume")
    assert resume.status_code == 409
    assert resume.json()["error"]["code"] == "not_incomplete"
    again = start(client, videoId=A)
    assert again.status_code == 409
    assert again.json()["error"]["code"] == "in_library"

    cancel_while_writing(client, SLOW)
    regenerate = start(client, videoId=SLOW, action="regenerate")
    assert regenerate.status_code == 409
    assert regenerate.json()["error"]["code"] == "incomplete"
    assert start(client, videoId="../../etc", action="resume").status_code == 404


def test_deleting_the_entry_with_the_active_job_is_refused(client: httpx.Client) -> None:
    assert start(client, videoId=SLOW).status_code == 202
    wait_for(client, lambda j: stage(j, "download") == "done")
    refused = client.delete(f"/api/library/{SLOW}")
    assert refused.status_code == 409
    assert entry(client, SLOW)["active"] is True
    client.delete("/api/jobs/current")
    assert client.delete(f"/api/library/{SLOW}").status_code == 204


def test_a_server_stop_mid_job_leaves_the_true_state(tmp_path: Path) -> None:
    library = tmp_path / "library"
    with serve(library) as first, httpx.Client(base_url=first.url) as client:
        assert start(client, videoId=SLOW).status_code == 202
        wait_for(client, lambda j: bool(j["article"]))

    with serve(library) as second, httpx.Client(base_url=second.url) as client:
        assert client.get("/api/jobs/current").json() is None
        # What was written before the stop is kept as a Partial Article.
        assert {"state": "partial", "nextStage": None, "active": False}.items() <= entry(client, SLOW).items()
        (library / SLOW / "article.partial.md").unlink()
        (library / SLOW / "article.md").write_text("# The old Article\n")
        assert start(client, videoId=SLOW, action="regenerate").status_code == 202
        wait_for(client, lambda j: stage(j, "write") == "running")

    with serve(library) as third, httpx.Client(base_url=third.url) as client:
        assert {"state": "complete", "nextStage": None}.items() <= entry(client, SLOW).items()
        assert client.get(f"/api/library/{SLOW}").json()["article"] == "# The old Article\n"
        assert start(client, videoId=SLOW, action="regenerate").status_code == 202
        assert read_events(client)[-1][0] == "done"
