"""The transcribe Stage: a canned Transcript, no speech, and (opt-in) the real Whisper model."""

import json
import shutil
import subprocess
from pathlib import Path

import httpx
import pytest
from conftest import Server
from test_job_happy_path import URL, VIDEO_ID, read_events

from watchless.adapters import Adapters
from watchless.transcriber import FakeTranscriber, RealTranscriber, Segment, Transcript, from_whisper
from watchless.video_source import FakeVideoSource
from watchless.writer import FakeWriter

CANNED = Transcript("fr", [Segment(0, 3, "Bonjour tout le monde.")])


@pytest.fixture
def adapters(request: pytest.FixtureRequest) -> Adapters:
    """The canned Transcript, unless a test parametrizes `adapters` with None for no speech."""
    return Adapters(FakeVideoSource(), FakeTranscriber(getattr(request, "param", CANNED)), FakeWriter())


def test_canned_transcript_with_progress(client: httpx.Client, server: Server) -> None:
    client.post("/api/jobs", json={"url": URL})
    events = read_events(client)

    percents = [e["progress"] for name, e in events if name == "progress" and e["stage"] == "transcribe"]
    assert percents == sorted(percents)
    assert 0 < percents[0] < 1
    assert percents[-1] == 1
    assert not any(name == "no_speech" for name, _ in events)
    # Whisper's guess ("fr" here) is only a hint: the Article language comes from the Writer.
    assert ("language", {"language": "en"}) in events
    snapshot = client.get("/api/jobs/current").json()
    assert snapshot["noSpeech"] is False
    assert snapshot["language"] == "en"
    assert client.get(f"/api/library/{VIDEO_ID}").json()["language"] == "en"

    transcript = json.loads((server.library / VIDEO_ID / "transcript.json").read_text())
    assert transcript == {
        "language": "fr",
        "segments": [{"start": 0, "end": 3, "text": "Bonjour tout le monde."}],
    }


@pytest.mark.parametrize("adapters", [None], indirect=True)
def test_no_speech_is_reported_not_an_error(client: httpx.Client, server: Server) -> None:
    client.post("/api/jobs", json={"url": URL})
    events = read_events(client)

    assert ("no_speech", {}) in events
    assert events[-1][0] == "done", "no speech is not a failure"
    snapshot = client.get("/api/jobs/current").json()
    assert snapshot["noSpeech"] is True
    assert snapshot["language"] == "en", "a Visuals-only Article gets its language from the Writer too"
    assert snapshot["error"] is None
    assert (server.library / VIDEO_ID / "article.md").read_text()


def whisper_segment(
    start: float, text: str, logprob: float = -0.3, no_speech: float = 0.01
) -> dict[str, object]:
    return {
        "start": start,
        "end": start + 2,
        "text": f" {text}",
        "avg_logprob": logprob,
        "no_speech_prob": no_speech,
    }


def test_unsure_speech_stays_in_the_saved_transcript() -> None:
    result = {
        "language": "en",
        "segments": [
            whisper_segment(0, "Hello everyone, welcome back."),
            whisper_segment(2, "mumbled but real words here", logprob=-1.4),
            whisper_segment(4, "   "),
        ],
    }
    transcript = from_whisper(result)
    assert transcript is not None
    assert [s.text for s in transcript.segments] == [
        "Hello everyone, welcome back.",
        "mumbled but real words here",
    ]


@pytest.mark.parametrize(
    "segments",
    [
        [whisper_segment(0, "Thank you.", logprob=-1.2)],  # a hallucination on a tone
        [whisper_segment(0, "la la la la la", logprob=-0.5, no_speech=0.9)],  # Whisper itself says silence
        [],
    ],
)
def test_no_confident_speech_means_no_speech(segments: list[dict[str, object]]) -> None:
    assert from_whisper({"language": "en", "segments": segments}) is None


def make_clip(path: Path, speech: bool) -> None:
    """A short mp4 with real spoken English, or with only a quiet tone."""
    if speech:
        aiff = path.with_suffix(".aiff")
        text = "Hello everyone. Today we talk about scene changes."
        subprocess.run(["say", "-o", str(aiff), text], check=True)
        audio = ["-i", str(aiff)]
    else:
        audio = ["-f", "lavfi", "-i", "sine=frequency=220:duration=8"]
    video = ["-f", "lavfi", "-i", "color=c=black:s=320x240:d=8"]
    subprocess.run(["ffmpeg", "-y", "-v", "error", *video, *audio, "-shortest", str(path)], check=True)


@pytest.mark.real
@pytest.mark.skipif(shutil.which("say") is None, reason="needs macOS say")
def test_real_whisper(tmp_path: Path) -> None:
    transcriber = RealTranscriber()
    speech, tone = tmp_path / "speech.mp4", tmp_path / "tone.mp4"
    make_clip(speech, True)
    make_clip(tone, False)

    seen: list[float] = []
    transcript = transcriber.transcribe(speech, seen.append)
    assert transcript is not None
    assert transcript.language == "en"
    assert "scene" in " ".join(s.text for s in transcript.segments).lower()
    assert seen
    assert seen[-1] == 1.0

    assert transcriber.transcribe(tone, lambda _: None) is None
