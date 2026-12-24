"""The write Stage: credentials up front, and refusals and failures as typed errors."""

from typing import Any

import httpx
import pytest
from test_job_happy_path import read_events

from watchless.writer import Coverage


def run_job(client: httpx.Client, video_id: str) -> list[tuple[str, Any]]:
    started = client.post("/api/jobs", json={"url": f"https://youtu.be/{video_id}"})
    assert started.status_code == 202
    return read_events(client)


def article_chunks(events: list[tuple[str, Any]]) -> str:
    """The whole text streamed so far: a snapshot carries what was written before the stream opened."""
    return "".join(
        e["article" if name == "snapshot" else "text"]
        for name, e in events
        if name in ("snapshot", "article")
    )


def test_health_reports_credentials(client: httpx.Client) -> None:
    assert client.get("/api/health").json() == {"anthropicCredentials": True}


def test_health_reports_missing_credentials(client: httpx.Client, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("WATCHLESS_FAKE_CREDENTIALS", "missing")
    assert client.get("/api/health").json() == {"anthropicCredentials": False}


def test_missing_credentials_fail_the_write_stage(
    client: httpx.Client, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setenv("WATCHLESS_FAKE_CREDENTIALS", "missing")
    events = run_job(client, "dQw4w9WgXcQ")
    assert events[-1][0] == "error"
    error = events[-1][1]
    assert (error["stage"], error["code"]) == ("write", "missing_credentials")
    assert "ant auth login" in error["message"]
    assert article_chunks(events) == ""


def test_refusal_is_a_typed_error_after_partial_text(client: httpx.Client) -> None:
    events = run_job(client, "writeRefuse")
    assert article_chunks(events).startswith("# How scene changes become Frames")
    assert events[-1][0] == "error"
    error = events[-1][1]
    assert (error["stage"], error["code"]) == ("write", "refused")
    assert error["message"]


def test_failure_partway_is_a_typed_error_after_partial_text(client: httpx.Client) -> None:
    events = run_job(client, "writeFailed")
    assert article_chunks(events).startswith("# How scene changes become Frames")
    assert events[-1][0] == "error"
    error = events[-1][1]
    assert (error["stage"], error["code"]) == ("write", "failed_partway")
    assert error["message"]


def test_write_progress_follows_the_timestamps_and_never_goes_back(client: httpx.Client) -> None:
    events = run_job(client, "dQw4w9WgXcQ")
    percents = [e["progress"] for name, e in events if name == "progress" and e["stage"] == "write"]
    assert percents == [0.33, 0.67, 1]  # sections at 0:02 and 0:04 of a 0:06 Video, then the whole Article


def coverage(text: str, duration: float, size: int = 3) -> list[float]:
    """Each new value as the text streams in, in chunks small enough to cut every timestamp."""
    reached = Coverage(duration)
    values = [reached.add(text[i : i + size]) for i in range(0, len(text), size)]
    return [v for i, v in enumerate(values) if v > (values[i - 1] if i else 0)]


def test_coverage_reads_both_timestamp_forms_and_ignores_times_past_the_end() -> None:
    assert coverage("intro, no times\n", 60) == []
    assert coverage("[0:15] then\n[0:30] and\nback to [0:10]\n", 60) == [0.25, 0.5]
    assert coverage("## Part [1:30:00]\n", 7200) == [0.75]
    assert coverage("[0:30] and an invented [9:59]\n", 60) == [0.5]
    assert coverage("[0:00]\n", 0) == []


@pytest.mark.parametrize(
    "code",
    [
        "Take `items[1:50]` first.\n",
        "Take ``a ` items[1:50]`` first.\n",
        "```python\nitems[1:50]\n```\n",
        "1. ```python\n   items[1:50]\n   ```\n",
        "> - ```\n>   items[1:50]\n>   ```\n",
        "- step\n\n  ~~~\n  items[1:50]\n  ```\n  items[1:55]\n  ~~~\n",
    ],
)
def test_coverage_ignores_code(code: str) -> None:
    assert coverage(f"{code}\nThen the point [0:15].\n", 120) == [0.125]
