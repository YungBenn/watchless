"""Frame cap, minimum gap and serving, through the API and the extractor."""

import itertools
import subprocess
from pathlib import Path

import httpx
import pytest
from conftest import Server
from test_job_happy_path import VIDEO_ID, jpeg_width, read_events

from watchless.frames import MIN_GAP, Moment, extract_frames, frame_cap, thin


def test_cap_is_one_per_minute_between_60_and_150() -> None:
    assert [frame_cap(d) for d in (0, 600, 3600, 7200, 9000, 20000)] == [60, 60, 60, 120, 150, 150]


def test_thinning_is_even_and_keeps_what_is_shown_longest() -> None:
    moments = [Moment(time=i, shown=9 if i % 3 == 1 else 2, ink=0) for i in range(150)]
    assert thin(moments[:5], 60) == moments[:5]
    kept = thin(moments, 50)
    assert [m.time for m in kept] == list(range(1, 150, 3))


def test_a_busy_video_is_thinned_to_the_cap_and_served(client: httpx.Client, server: Server) -> None:
    video_id = "busyvideo01"  # the fake Video source serves 90 cuts in 108 s for this id
    assert client.post("/api/jobs", json={"url": f"https://youtu.be/{video_id}"}).status_code == 202
    events = read_events(client)
    assert events[-1][0] == "done"

    frames = client.get("/api/jobs/current").json()["frames"]
    assert len(frames) == 60, "90 pictures thinned to the cap"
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


def test_a_minimum_gap_is_kept_between_frames(tmp_path: Path) -> None:
    # A new drawing on a new colour every 0.25 s for 6 s.
    shots = [
        f"color={'black' if i % 2 else 'white'}:s=640x360:r=20:d=0.25,"
        f"drawbox=x={20 + 90 * (i % 6)}:y={20 + 80 * (i // 6)}:w=90:h=70:t=4:c=gray"
        for i in range(24)
    ]
    video = make_video(tmp_path / "rapid.mp4", *shots)
    frames = extract_frames(video, tmp_path / "frames", 6, lambda _: None)
    assert len(frames) >= 4
    assert all(b.time - a.time >= MIN_GAP for a, b in itertools.pairwise(frames))


def make_video(path: Path, *shots: str) -> Path:
    """A video of ffmpeg lavfi sources, one after the other. Drawn with boxes: Homebrew's ffmpeg may lack drawtext."""
    chains = "".join(f"{shot},format=yuv420p,setsar=1[s{i}];" for i, shot in enumerate(shots))
    joined = "".join(f"[s{i}]" for i in range(len(shots)))
    subprocess.run(
        ["ffmpeg", "-loglevel", "error", "-filter_complex",
         f"{chains}{joined}concat=n={len(shots)}[v]", "-map", "[v]", str(path)],
        check=True,
    )  # fmt: skip
    return path


def board(seconds: float, *boxes: tuple[int, int, float, float]) -> str:
    """An empty white board where a drawn box appears at x, y between two times."""
    drawn = "".join(
        f",drawbox=x={x}:y={y}:w=120:h=80:t=4:c=black:enable='between(t,{start},{end})'"
        for x, y, start, end in boxes
    )
    return f"color=white:s=640x360:r=10:d={seconds}{drawn}"


SCENE = "testsrc2=s=640x360:r=10:d=3,trim=end_frame=1,loop=29:1,setpts=N/10/TB"


def times_of(video: Path, tmp_path: Path, duration: float) -> list[float]:
    return [f.time for f in extract_frames(video, tmp_path / "frames", duration, lambda _: None)]


def test_a_board_that_starts_empty_is_shown_once_it_is_drawn(tmp_path: Path) -> None:
    video = make_video(tmp_path / "v.mp4", SCENE, board(9, (40, 40, 2, 99), (240, 140, 4, 99)))
    # The board cuts in empty at 3 s; its two drawings are complete at 7 s.
    assert times_of(video, tmp_path, 12) == [0, 7]


def test_an_empty_part_gives_no_frame(tmp_path: Path) -> None:
    video = make_video(
        tmp_path / "v.mp4", SCENE, board(4), "color=black:s=640x360:r=10:d=3", SCENE + ",hflip"
    )
    assert times_of(video, tmp_path, 13) == [0, 10]


def test_a_logo_does_not_make_an_empty_part_count(tmp_path: Path) -> None:
    logo = ",drawbox=x=590:y=320:w=30:h=20:t=4:c=black"
    video = make_video(tmp_path / "v.mp4", SCENE + logo, board(6) + logo, SCENE + ",hflip" + logo)
    assert times_of(video, tmp_path, 12) == [0, 9]


def test_a_board_wiped_without_a_cut_gives_a_frame_of_each_drawing(tmp_path: Path) -> None:
    video = make_video(tmp_path / "v.mp4", board(12, (40, 40, 1, 5), (240, 40, 2, 5), (440, 220, 7, 99)))
    assert times_of(video, tmp_path, 12) == [2, 7]


def test_a_slide_that_fades_in_is_shown_at_full_strength(tmp_path: Path) -> None:
    slide = board(6, (40, 40, 0, 99), (240, 140, 0, 99)) + ",fade=in:d=2:c=white"
    [time] = times_of(make_video(tmp_path / "v.mp4", slide), tmp_path, 6)
    assert 1.5 <= time <= 2.5


def test_a_long_drawing_is_also_shown_on_the_way(tmp_path: Path) -> None:
    boxes = [(20 + 150 * (i % 4), 20 + 110 * (i // 4), 20.0 * i, 999.0) for i in range(12)]
    times = times_of(make_video(tmp_path / "v.mp4", board(240, *boxes)), tmp_path, 240)
    assert times[-1] == 220
    assert 1 <= len(times) - 1 <= 3


def test_a_plain_video_still_gives_a_frame(tmp_path: Path) -> None:
    assert len(times_of(make_video(tmp_path / "v.mp4", board(3)), tmp_path, 3)) == 1


def test_frames_keep_the_width_of_the_video_up_to_1280(tmp_path: Path) -> None:
    for size, width in (("1920x1080", 1280), ("640x360", 640)):
        video = make_video(tmp_path / f"{size}.mp4", f"testsrc2=s={size}:r=10:d=1")
        extract_frames(video, tmp_path / "frames", 1, lambda _: None)
        assert jpeg_width(tmp_path / "frames" / "0001.jpg") == width


def test_frames_together_fit_in_one_request(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    video = make_video(tmp_path / "v.mp4", "testsrc2=s=1280x720:r=10:d=1,noise=alls=60")
    extract_frames(video, tmp_path / "sharp", 1, lambda _: None)
    sharp = (tmp_path / "sharp" / "0001.jpg").stat().st_size
    monkeypatch.setattr("watchless.frames.MAX_BYTES", sharp // 2)
    extract_frames(video, tmp_path / "small", 1, lambda _: None)
    assert (tmp_path / "small" / "0001.jpg").stat().st_size <= sharp // 2
