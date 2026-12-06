"""Adapter selection: one setting at server start picks real or fake outside boundaries."""

from dataclasses import dataclass

from watchless.transcriber import FakeTranscriber, RealTranscriber, Transcriber
from watchless.video_source import FakeVideoSource, RealVideoSource, VideoSource
from watchless.writer import FakeWriter, RealWriter, Writer


@dataclass
class Adapters:
    video_source: VideoSource
    transcriber: Transcriber
    writer: Writer


def select_adapters(kind: str) -> Adapters:
    if kind == "fake":
        return Adapters(FakeVideoSource(), FakeTranscriber(), FakeWriter())
    if kind == "real":
        return Adapters(RealVideoSource(), RealTranscriber(), RealWriter())
    raise ValueError(f"WATCHLESS_ADAPTERS must be 'real' or 'fake', not {kind!r}")
