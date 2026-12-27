"""What the real Writer sends to Claude. Built offline: no test calls the Anthropic API."""

import base64
from pathlib import Path

from watchless.frames import Frame
from watchless.transcriber import Segment, Transcript
from watchless.video_source import Chapter, Metadata
from watchless.writer import build_request, split_language

META = Metadata(
    id="dQw4w9WgXcQ",
    title="Deploys without downtime",
    channel="Ops Notes",
    description="Rolling updates, explained.",
    duration=3725,
    thumbnail="",
    chapters=[Chapter("Intro", 0), Chapter("Rolling updates", 65), Chapter("Wrap up", 3700)],
)
TRANSCRIPT = Transcript(
    language="id",
    segments=[Segment(0, 4, " Halo semua."), Segment(3725 - 20, 3725, "Sampai jumpa.")],
)


def request_for(tmp_path: Path, transcript: Transcript | None) -> dict[str, object]:
    (tmp_path / "f1.jpg").write_bytes(b"one")
    (tmp_path / "f2.jpg").write_bytes(b"two")
    frames = [Frame(1, "f1.jpg", 2.0), Frame(2, "f2.jpg", 3661.0)]
    return build_request(META, transcript, frames, tmp_path, visuals_only=transcript is None)


def texts(request: dict[str, object]) -> str:
    content = request["messages"][0]["content"]  # type: ignore[index]
    return "\n".join(b["text"] for b in content if b["type"] == "text")  # type: ignore[union-attr]


def test_request_settings(tmp_path: Path) -> None:
    r = request_for(tmp_path, TRANSCRIPT)
    assert r["model"] == "claude-opus-5-5"
    assert r["max_tokens"] == 128_000
    assert r["thinking"] == {"type": "adaptive"}
    assert r["output_config"] == {"effort": "medium"}
    assert r["fallbacks"] == "default"
    assert r["betas"] == ["server-side-fallback-2026-07-01"]


def test_prompt_states_every_rule(tmp_path: Path) -> None:
    system = str(request_for(tmp_path, TRANSCRIPT)["system"])
    for rule in [
        "keeps every point",
        "Do not summarize or compress",
        'one "## " section per chapter',
        "language most of the transcript is spoken in",
        "<!-- language: xx -->",
        "[m:ss]",
        "[h:mm:ss]",
        "[[F3: ",
        "one short line of plain text",
        "short opening paragraph",
        "correct them from the title",
        "Write only what the video says or shows",
        "empty or nearly empty screens",
        "only the clearest and most complete one",
        "go through the Frames one by one",
        "place every Frame that helps",
        "several when it covers several things",
        "at a different step, or with different content, is not the same thing",
    ]:
        assert rule in system


def test_writer_gets_metadata_transcript_and_numbered_frames(tmp_path: Path) -> None:
    r = request_for(tmp_path, TRANSCRIPT)
    text = texts(r)
    assert "Title: Deploys without downtime" in text
    assert "Channel: Ops Notes" in text
    assert "Duration: 1:02:05" in text
    assert "[0:00] Intro\n[1:05] Rolling updates\n[1:01:40] Wrap up" in text
    assert "Rolling updates, explained." in text
    assert "[0:00] Halo semua.\n[1:01:45] Sampai jumpa." in text
    assert "Frame [[F1]] at [0:02]" in text
    assert "Frame [[F2]] at [1:01:01]" in text

    content = r["messages"][0]["content"]  # type: ignore[index]
    images = [b["source"]["data"] for b in content if b["type"] == "image"]  # type: ignore[index]
    assert images == [base64.b64encode(b"one").decode(), base64.b64encode(b"two").decode()]


def test_visuals_only_says_there_is_no_speech(tmp_path: Path) -> None:
    text = texts(request_for(tmp_path, None))
    assert "no speech" in text
    assert "Halo" not in text


def test_the_language_line_is_split_from_the_article() -> None:
    assert split_language("<!-- language: id -->\n# Judul\n") == ("id", "# Judul\n")
    assert split_language("  <!--language: pt-BR-->\n# Título") == ("pt-BR", "# Título")
    assert split_language("# No line\n") == (None, "# No line\n")
