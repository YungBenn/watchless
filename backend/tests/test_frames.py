"""Frame cap, minimum gap and serving, through the API and the extractor."""

import itertools
import subprocess
from pathlib import Path

import httpx
from conftest import Server
from test_job_happy_path import VIDEO_ID, jpeg_width, read_events

from watchless.frames import MIN_GAP, extract_frames, frame_cap, thin


def test_cap_is_one_per_minute_between_60_and_150() -> None:
    assert [frame_cap(d) for d in (0, 600, 3600, 7200, 9000, 20000)] == [60, 60, 60, 120, 150, 150]


def test_thinning_is_even_and_keeps_first_and_last() -> None:
    assert thin(5, 60) == [0, 1, 2, 3, 4]
    kept = thin(150, 60)
    assert len(kept) == 60 and kept[0] == 0 and kept[-1] == 149
    gaps = {b - a for a, b in itertools.pairwise(kept)}
    assert gaps <= {2, 3}


def test_a_busy_video_is_thinned_to_the_cap_and_served(client: httpx.Client, server: Server) -> None:
    video_id = "busyvideo01"  # the fake Video source serves 90 cuts in 108 s for this id
    assert client.post("/api/jobs", json={"url": f"https://youtu.be/{video_id}"}).status_code == 202
    events = read_events(client)
    assert events[-1][0] == "done"

    frames = client.get("/api/jobs/current").json()["frames"]
    assert len(frames) == 60, "90 scene changes thinned to the cap"
    assert [f["index"] for f in frames] == list(range(1, 61))
    assert frames[0]["time"] == 0
    assert all(b["time"] - a["time"] >= MIN_GAP for a, b in itertools.pairwise(frames))

    files = sorted(p.name for p in (server.library / video_id / "frames").iterdir())
    assert files == [f["file"] for f in frames], "files are renumbered so [[F<n>]] is file n"

    image = client.get(f"/api/library/{video_id}/frames/0060.jpg")
    assert image.status_code == 200 and image.headers["content-type"] == "image/jpeg"
    assert client.get(f"/api/library/{video_id}/frames/0061.jpg").status_code == 404
    assert client.get(f"/api/library/{video_id}/frames/..%2Fmeta.json").status_code == 404


def test_frames_of_the_fixture_are_served(client: httpx.Client, server: Server) -> None:
    client.post("/api/jobs", json={"url": f"https://youtu.be/{VIDEO_ID}"})
    read_events(client)
    assert [f["index"] for f in client.get("/api/jobs/current").json()["frames"]] == [1, 2, 3]
    assert client.get(f"/api/library/{VIDEO_ID}/frames/0001.jpg").status_code == 200
    assert jpeg_width(server.library / VIDEO_ID / "frames" / "0001.jpg") == 1024


def test_a_minimum_gap_is_kept_between_frames(tmp_path: Path) -> None:
    video = tmp_path / "rapid.mp4"  # black and white every 0.25 s for 6 s
    subprocess.run(
        ["ffmpeg", "-loglevel", "error", "-f", "lavfi", "-i",
         "color=s=160x90:r=20:d=6,geq=lum='255*mod(floor(T/0.25),2)':cb=128:cr=128", str(video)],
        check=True,
    )  # fmt: skip
    frames = extract_frames(video, tmp_path / "frames", 6, lambda _: None)
    assert len(frames) >= 4
    assert all(b.time - a.time >= MIN_GAP for a, b in itertools.pairwise(frames))
