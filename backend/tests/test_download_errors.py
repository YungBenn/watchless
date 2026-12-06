"""A blocked download and a dropped network end the Job with a plain explanation and a next step."""

import httpx
import pytest
from test_job_happy_path import read_events

CASES = [
    (
        "dl_blocked_",
        "blocked",
        "YouTube blocked the request. Wait a few minutes and try again, or update yt-dlp.",
    ),
    (
        "dl_offline_",
        "network",
        "Watchless can't reach YouTube. Check your internet connection and try again.",
    ),
]


@pytest.mark.parametrize(("video_id", "code", "message"), CASES)
def test_download_failure_is_explained(client: httpx.Client, video_id: str, code: str, message: str) -> None:
    assert client.post("/api/jobs", json={"url": f"https://youtu.be/{video_id}"}).status_code == 202

    events = read_events(client)

    progress = [e["progress"] for name, e in events if name == "progress" and e["stage"] == "download"]
    assert progress, "the download reported progress before it failed"
    error = {"stage": "download", "code": code, "message": message}
    assert events[-1] == ("error", error)
    assert not any(name == "stage" and e["stage"] == "transcribe" for name, e in events)

    snapshot = client.get("/api/jobs/current").json()
    assert snapshot["status"] == "failed"
    assert snapshot["error"] == error
    assert next(s for s in snapshot["stages"] if s["name"] == "download")["status"] == "failed"
