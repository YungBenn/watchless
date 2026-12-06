"""The fake-mode reset that gives every E2E test a clean server."""

from pathlib import Path

import httpx
from conftest import Server
from fastapi.testclient import TestClient

from watchless.app import create_app


def test_reset_waits_for_the_job_then_forgets_it_and_empties_the_library(
    server: Server, client: httpx.Client
) -> None:
    (server.library / "old_video_1").mkdir(parents=True)
    assert client.post("/api/jobs", json={"url": "https://youtu.be/dQw4w9WgXcQ"}).status_code == 202

    assert client.post("/api/test/reset").status_code == 204

    assert client.get("/api/jobs/current").json() is None
    assert list(server.library.iterdir()) == []
    # A new Job starts right away: the old one is not left running.
    assert client.post("/api/jobs", json={"url": "https://youtu.be/dQw4w9WgXcQ"}).status_code == 202


def test_reset_is_not_mounted_with_real_adapters(tmp_path: Path) -> None:
    client = TestClient(create_app(library=tmp_path, adapters="real"))
    assert client.post("/api/test/reset").status_code == 404
