"""GET /api/preview: URL forms, metadata, long-video estimate and every refusal."""

import httpx
import pytest

from watchless.video_ref import is_video_id, parse_video_id
from watchless.video_source import classify

ID = "dQw4w9WgXcQ"


@pytest.mark.parametrize(
    "url",
    [
        f"https://www.youtube.com/watch?v={ID}",
        f"https://youtube.com/watch?v={ID}&t=42s",
        f"https://www.youtube.com/watch?v={ID}&list=PLabc123&index=2",
        f"https://m.youtube.com/watch?v={ID}",
        f"https://music.youtube.com/watch?v={ID}",
        f"https://youtu.be/{ID}",
        f"https://youtu.be/{ID}?t=42&si=abc",
        f"https://www.youtube.com/shorts/{ID}",
        f"https://www.youtube.com/embed/{ID}",
        f"https://www.youtube.com/live/{ID}?feature=share",
        f"  www.youtube.com/watch?v={ID}  ",
    ],
)
def test_every_url_form_resolves_to_the_same_id(url: str) -> None:
    assert parse_video_id(url) == ID


@pytest.mark.parametrize(
    "url",
    [
        "",
        "not a url",
        "https://example.com/watch?v=" + ID,
        "https://www.youtube.com/watch?v=short",
        "https://www.youtube.com/watch",
        "https://www.youtube.com/playlist?list=PLabc123",
        "https://www.youtube.com/@somechannel",
        "ftp://youtu.be/" + ID,
        "https://notyoutube.com/shorts/" + ID,
        "https://youtu.be/",
        f"https://www.youtube.com/watch?v={ID}%0A",
    ],
)
def test_other_links_are_not_videos(url: str) -> None:
    assert parse_video_id(url) is None


def test_video_ids_are_exactly_eleven_ascii_id_characters() -> None:
    assert is_video_id(ID)
    assert is_video_id("a-b_c012345")
    for bad in (f"{ID}\n", "dQw4w9WgXcé", "dQw4w9WgXc", f"{ID}A", "dQw4w9WgX/c"):
        assert not is_video_id(bad), bad


def test_frame_and_entry_routes_refuse_non_ascii_ids(client: httpx.Client) -> None:
    for path in ("/api/library/dQw4w9WgXcé", "/api/library/dQw4w9WgXcé/frames/0001.jpg"):
        assert client.get(path).status_code == 404


def test_preview_returns_metadata(client: httpx.Client) -> None:
    body = client.get("/api/preview", params={"url": f"https://youtu.be/{ID}?t=9"}).json()
    assert body == {
        "videoId": ID,
        "title": "How scene changes become Frames",
        "channel": "Watchless Fixtures",
        "duration": 6,
        "thumbnail": body["thumbnail"],
        "estimate": None,
        "library": None,
    }
    assert body["thumbnail"]


@pytest.mark.parametrize("url", ["https://example.com/video", "nonsense", ""])
def test_preview_rejects_bad_links(client: httpx.Client, url: str) -> None:
    response = client.get("/api/preview", params={"url": url})
    assert response.status_code == 422
    assert response.json()["error"] == {"code": "invalid_url", "message": "That isn't a YouTube link"}


@pytest.mark.parametrize(
    ("video_id", "code", "status", "words"),
    [
        ("private_vid", "private", 422, "private"),
        ("age_limited", "age_restricted", 422, "age-restricted"),
        ("region_lock", "region_locked", 422, "country"),
        ("members_vid", "members_only", 422, "members"),
        ("deleted_vid", "deleted", 422, "deleted"),
        ("live_stream", "live", 422, "still in progress"),
        ("blocked_vid", "blocked", 502, "blocked"),
        ("offline_vid", "network", 502, "internet"),
    ],
)
def test_videos_that_cannot_be_processed_get_a_plain_explanation(
    client: httpx.Client, video_id: str, code: str, status: int, words: str
) -> None:
    response = client.get("/api/preview", params={"url": f"https://youtu.be/{video_id}"})
    assert response.status_code == status
    error = response.json()["error"]
    assert error["code"] == code
    assert words in error["message"]


def test_over_three_hours_has_an_estimate_and_can_still_start(client: httpx.Client) -> None:
    body = client.get("/api/preview", params={"url": "https://youtu.be/long_4_hour"}).json()
    assert body["duration"] == 4 * 3600
    assert body["estimate"]["minutes"] > 0
    assert body["estimate"]["costUsd"] > 0
    assert client.post("/api/jobs", json={"url": "https://youtu.be/long_4_hour"}).status_code == 202


def test_exactly_three_hours_has_no_estimate(client: httpx.Client) -> None:
    body = client.get("/api/preview", params={"url": "https://youtu.be/exactly_3_h"}).json()
    assert body["estimate"] is None


@pytest.mark.parametrize(
    ("message", "code"),
    [
        ("ERROR: [youtube] x: Private video. Sign in if you've been granted access", "private"),
        (
            "ERROR: [youtube] x: Sign in to confirm your age. This video may be inappropriate",
            "age_restricted",
        ),
        (
            "ERROR: [youtube] x: The uploader has not made this video available in your country",
            "region_locked",
        ),
        ("ERROR: [youtube] x: Join this channel to get access to members-only content", "members_only"),
        ("ERROR: [youtube] x: Sign in to confirm you're not a bot", "blocked"),
        ("ERROR: Unable to download webpage: <urlopen error [Errno 8] nodename>", "network"),
        ("ERROR: [youtube] x: Video unavailable. This video has been removed", "deleted"),
    ],
)
def test_yt_dlp_messages_map_to_typed_errors(message: str, code: str) -> None:
    assert classify(message) == code
