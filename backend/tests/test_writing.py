"""The write Stage: credentials up front, and refusals and failures as typed errors."""

from typing import Any

import httpx
import pytest
from test_job_happy_path import read_events

from watchless.writer import covered


def run_job(client: httpx.Client, video_id: str) -> list[tuple[str, Any]]:
    started = client.post("/api/jobs", json={"url": f"https://youtu.be/{video_id}"})
    assert started.status_code == 202
    return read_events(client)


def article_chunks(events: list[tuple[str, Any]]) -> str:
    return "".join(e["text"] for name, e in events if name == "article")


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


def test_covered_reads_both_timestamp_forms_and_ignores_times_past_the_end() -> None:
    assert covered("intro, no times", 60) == 0
    assert covered("[0:15] then [0:30] and back to [0:10]", 60) == 0.5
    assert covered("## Part [1:30:00]", 7200) == 0.75
    assert covered("[0:30] and an invented [9:59]", 60) == 0.5
    assert covered("[0:00]", 0) == 0
