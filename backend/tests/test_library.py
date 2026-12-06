"""The Library through the API: list, search, open and delete entries."""

import time

import httpx

A = "aaaaaaaaaaa"
B = "bbbbbbbbbbb"


def process(client: httpx.Client, video_id: str) -> None:
    assert client.post("/api/jobs", json={"url": f"https://youtu.be/{video_id}"}).status_code == 202
    for _ in range(300):
        if client.get("/api/jobs/current").json()["status"] != "running":
            return
        time.sleep(0.05)
    raise AssertionError("job never finished")


def test_list_is_newest_first_and_searchable(client: httpx.Client) -> None:
    assert client.get("/api/library").json() == []
    process(client, A)
    process(client, B)

    entries = client.get("/api/library").json()
    assert [e["videoId"] for e in entries] == [B, A]
    assert entries[0]["state"] == "complete"
    assert entries[0]["active"] is False
    assert {"title", "channel", "duration", "thumbnail"} <= entries[0].keys()

    title = entries[0]["title"]
    channel = entries[0]["channel"]
    assert len(client.get("/api/library", params={"q": title.upper()}).json()) == 2
    assert len(client.get("/api/library", params={"q": channel[:3].lower()}).json()) == 2
    assert client.get("/api/library", params={"q": "no such thing"}).json() == []


def test_entry_returns_article_frames_and_flags(client: httpx.Client) -> None:
    process(client, A)
    entry = client.get(f"/api/library/{A}").json()
    assert entry["article"] == client.get("/api/jobs/current").json()["article"]
    assert [f["time"] for f in entry["frames"]] == [0, 2, 4]
    assert entry["partial"] is False
    assert entry["visualsOnly"] is False
    assert entry["state"] == "complete"
    assert client.get(f"/api/library/{B}").status_code == 404
    assert client.get("/api/library/..%2F..").status_code == 404


def test_delete_removes_the_entry(client: httpx.Client) -> None:
    process(client, A)
    assert client.delete(f"/api/library/{A}").status_code == 204
    assert client.get(f"/api/library/{A}").status_code == 404
    assert client.get("/api/library").json() == []
    assert client.get("/api/jobs/current").json() is None
    assert client.delete(f"/api/library/{A}").status_code == 404


def test_preview_reports_library_state(client: httpx.Client) -> None:
    url = f"https://youtu.be/{A}"
    assert client.get("/api/preview", params={"url": url}).json()["library"] is None
    process(client, A)
    assert client.get("/api/preview", params={"url": url}).json()["library"] == {
        "state": "complete",
        "nextStage": None,
    }
