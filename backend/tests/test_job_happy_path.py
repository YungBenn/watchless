"""Submit a URL, follow the Job's events, end with an Article in the Library."""

import json
import subprocess
from pathlib import Path
from typing import Any

import httpx
from conftest import Server

URL = "https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=42s"
VIDEO_ID = "dQw4w9WgXcQ"
STAGES = ["download", "transcribe", "frames", "write"]


def read_events(client: httpx.Client) -> list[tuple[str, Any]]:
    """Reads the SSE stream until the server closes it at the end of the Job."""
    events: list[tuple[str, Any]] = []
    with client.stream("GET", "/api/jobs/current/events") as response:
        assert response.status_code == 200
        assert response.headers["content-type"].startswith("text/event-stream")
        name = ""
        for line in response.iter_lines():
            if line.startswith("event: "):
                name = line.removeprefix("event: ")
            elif line.startswith("data: "):
                events.append((name, json.loads(line.removeprefix("data: "))))
    return events


def jpeg_width(path: Path) -> int:
    out = subprocess.run(
        ["ffprobe", "-v", "error", "-show_entries", "stream=width", "-of", "csv=p=0", str(path)],
        capture_output=True,
        text=True,
        check=True,
    )
    return int(out.stdout.strip())


def test_url_becomes_article_in_library(client: httpx.Client, server: Server) -> None:
    started = client.post("/api/jobs", json={"url": URL})
    assert started.status_code == 202
    assert started.json()["videoId"] == VIDEO_ID
    assert [s["name"] for s in started.json()["stages"]] == STAGES

    events = read_events(client)

    # A reconnect catches up: the stream starts with a snapshot.
    assert events[0][0] == "snapshot"
    assert events[0][1]["videoId"] == VIDEO_ID

    # Stages run as download, then transcribe and frames in parallel, then write.
    order = [f"{e['stage']}:{e['status']}" for name, e in events if name == "stage"]
    assert order.index("download:done") < order.index("transcribe:running")
    assert order.index("download:done") < order.index("frames:running")
    assert order.index("transcribe:running") < order.index("frames:done")
    assert order.index("frames:running") < order.index("transcribe:done")
    assert order.index("transcribe:done") < order.index("write:running")
    assert order.index("frames:done") < order.index("write:running")
    assert order[-1] == "write:done"

    progress = {e["stage"] for name, e in events if name == "progress"}
    assert progress >= {"download", "transcribe", "frames"}

    chunks = [e["text"] for name, e in events if name == "article"]
    assert len(chunks) > 1, "the Article streams in chunks"
    article = "".join(chunks)
    assert article.startswith("# ")
    assert events[-1] == ("done", {"videoId": VIDEO_ID})

    snapshot = client.get("/api/jobs/current").json()
    assert snapshot["status"] == "done"
    assert snapshot["article"] == article
    assert all(s["status"] == "done" and s["progress"] == 1 for s in snapshot["stages"])

    entry = server.library / VIDEO_ID
    meta = json.loads((entry / "meta.json").read_text())
    assert meta["id"] == VIDEO_ID
    assert meta["title"]
    transcript = json.loads((entry / "transcript.json").read_text())
    assert transcript["segments"][0]["text"]
    frames = json.loads((entry / "frames.json").read_text())
    # The fixture video has three solid-colour scenes of 2 s each.
    assert [f["time"] for f in frames] == [0, 2, 4]
    for frame in frames:
        assert jpeg_width(entry / "frames" / frame["file"]) == 1024
    assert (entry / "article.md").read_text() == f"<!-- language: en -->\n{article}"
    stored = client.get(f"/api/library/{VIDEO_ID}").json()
    assert (stored["article"], stored["language"]) == (article, "en")
    assert not list(entry.glob("video.*")), "the video file goes once Transcript and Frames exist"


def test_second_job_while_busy_is_refused(client: httpx.Client) -> None:
    assert client.post("/api/jobs", json={"url": URL}).status_code == 202
    busy = client.post("/api/jobs", json={"url": "https://youtu.be/aaaaaaaaaaa"})
    assert busy.status_code == 409
    assert busy.json()["error"]["message"] == "A video is already processing"


def test_invalid_url_is_rejected(client: httpx.Client) -> None:
    response = client.post("/api/jobs", json={"url": "https://example.com/video"})
    assert response.status_code == 422
    assert response.json()["error"]["code"] == "invalid_url"


def test_no_job_yet(client: httpx.Client) -> None:
    assert client.get("/api/jobs/current").json() is None
    assert client.get("/api/jobs/current/events").status_code == 404
