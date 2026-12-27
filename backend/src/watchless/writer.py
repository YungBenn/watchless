"""Writer: streams the Article for a Video (outside boundary)."""

import base64
import os
import re
import time
from collections.abc import Callable, Generator
from contextlib import closing
from pathlib import Path
from typing import Any, Protocol

import anthropic
from anthropic.types.beta import BetaContentBlockParam

from watchless.errors import WatchlessError
from watchless.frames import Frame
from watchless.transcriber import Transcript
from watchless.video_source import Metadata

MODEL = "claude-opus-5-5"


def missing_credentials() -> WatchlessError:
    return WatchlessError(
        "missing_credentials",
        "Writing needs Anthropic API credentials. Run ant auth login, "
        "or set ANTHROPIC_API_KEY and restart Watchless.",
    )


NETWORK_MESSAGE = "Couldn't reach Anthropic. Check the internet connection, then Regenerate or Resume."


def refused() -> WatchlessError:
    return WatchlessError(
        "refused",
        "Claude declined to write an article about this video. "
        "Regenerate to try again, or keep what was written.",
    )


def failed_partway(why: str) -> WatchlessError:
    return WatchlessError(
        "failed_partway", f"Writing stopped partway: {why} Regenerate to write the whole Article again."
    )


class Writer(Protocol):
    def has_credentials(self) -> bool:
        """Whether writing can start, checked before it does."""
        ...

    def write(
        self,
        meta: Metadata,
        transcript: Transcript | None,
        frames: list[Frame],
        frames_dir: Path,
        visuals_only: bool,
    ) -> Generator[str]:
        """Yields the language line (see split_language), then Article Markdown in chunks as it is
        written, and may yield "" while it has no text yet. Fails with a typed WatchlessError."""
        ...


FAKE_ARTICLE = """# How scene changes become Frames

The video walks through three scenes, each held for two seconds, to show how a change in the picture becomes a Frame.

## The ember slide [0:00]

Every video starts on an ember slide [0:00]. It fills the whole picture with **one warm colour**, so the first Frame is easy to spot.

[[F1: The ember slide, one warm colour from edge to edge]]

## The cut to ink [0:02]

Then the picture cuts to ink [0:02]. The change is large enough that scene detection keeps it:

- the colour flips from ember to near-black
- nothing else moves

[[F2: The ink slide right after the cut]]

## Ending on paper [0:04]

And it ends on paper [0:04], the third and last Frame.

[[F3]]

> Don't watch it. Read it.
"""


# The Writer starts its reply with the Article language, chosen from the whole Transcript, as an
# HTML comment line. It is stored the same way at the top of article.md, so text and language are
# always saved together.
LANGUAGE_LINE = re.compile(r"\s*<!--\s*language:\s*([A-Za-z]{2,3}(?:-[A-Za-z0-9]+)*)\s*-->[ \t]*\n?")


def split_language(text: str) -> tuple[str | None, str]:
    """The language code from a leading language line, and the text after it."""
    match = LANGUAGE_LINE.match(text)
    return (match[1], text[match.end() :]) if match else (None, text)


def language_line(language: str | None) -> str:
    return f"<!-- language: {language} -->\n" if language else ""


def strip_language(stream: Generator[str], found: Callable[[str], object]) -> Generator[str]:
    """Passes a Writer's stream through without its language line, which goes to `found`."""
    with closing(stream):
        head = ""
        for chunk in stream:
            head += chunk
            # The first line with text in it decides: leading blank lines may come before the marker.
            if "\n" in head.lstrip() or len(head) > 200:
                break
            yield ""  # nothing to show yet, but a cancelled Job can still stop here
        language, rest = split_language(head)
        if language:
            found(language)
        yield rest
        yield from stream


class FakeWriter:
    """Streams FAKE_ARTICLE. Video id writeRefuse refuses, writeFailed fails and writeNoWifi loses the network, all partway, and
    ids starting with "slow" take several seconds, long enough to cancel.
    ids starting with "flaky" fail partway the first time only.
    WATCHLESS_FAKE_CREDENTIALS=missing makes the credentials missing. The Article language is always en."""

    def __init__(self) -> None:
        self.flaked: set[str] = set()

    def has_credentials(self) -> bool:
        return os.environ.get("WATCHLESS_FAKE_CREDENTIALS") != "missing"

    def write(
        self,
        meta: Metadata,
        transcript: Transcript | None,
        frames: list[Frame],
        frames_dir: Path,
        visuals_only: bool,
    ) -> Generator[str]:
        if not self.has_credentials():
            raise missing_credentials()
        yield language_line("en")
        for n, chunk in enumerate(re.findall(r"\S+\s*", FAKE_ARTICLE)):
            if n == 20 and meta.id == "writeRefuse":
                raise refused()
            if n == 20 and meta.id == "writeNoWifi":
                raise WatchlessError("network", NETWORK_MESSAGE)
            if n == 20 and meta.id.startswith("flaky") and meta.id not in self.flaked:
                self.flaked.add(meta.id)
                raise failed_partway("the connection to Claude closed.")
            if n == 20 and meta.id == "writeFailed":
                raise failed_partway("the connection to Claude closed.")
            time.sleep(0.05 if meta.id.startswith("slow") else 0.01)
            yield chunk


SYSTEM_PROMPT = """You turn a YouTube video into an article that someone reads instead of watching the video. You get the video's metadata, its transcript with timestamps, and Frames: still images of what the video shows, numbered and timestamped.

Rules for the article:

1. Keep everything. Write a complete, section-by-section article that keeps every point, argument, example, step, number, name, quote and caveat from the video. Do not summarize or compress: someone who reads the article must learn everything someone who watched the video would. The article is as long as the content needs. Leave out only filler such as greetings, sponsor reads and requests to like or subscribe.
2. Sections. Start with a single "# " heading for the article, then a short opening paragraph that says what the video is about and what it concludes or teaches, before the first section. If the metadata lists chapters, write one "## " section per chapter, in the same order, titled after the chapter. Without chapters, make "## " sections that follow the video's own topic changes. Use "### " headings to split a long section.
3. Clear writing. Turn speech into good written prose: drop false starts, filler words and repeated sentences, and say each point once, in full, where it belongs. Write direct sentences and short paragraphs with one idea each, and make clear how each point follows from the one before. Explain a term where it first appears, the way the video explains it. Use plain words, not metaphor or flourish. Use a numbered list for steps, a table for comparisons, a code block for code and a block quote for words worth quoting exactly; write everything else as paragraphs, not as bullets.
4. Accuracy. Write only what the video says or shows. The transcript is made by speech recognition, so it mishears names, terms and numbers: correct them from the title, the description and the text visible in the Frames, and where it stays unclear, do not guess a detail. Keep the speaker's opinions and uncertainty as theirs, not as fact.
5. Language. Write the whole article, headings included, in the language most of the transcript is spoken in, even when the title or description is in another language. Keep names, code and quoted on-screen text as they are. With no transcript, use the language of the title and the text on screen. Start your reply with one line naming that language as <!-- language: xx -->, where xx is its ISO 639-1 code, such as <!-- language: id --> for Indonesian.
6. Timestamps. Mark where each point is made in the video with a timestamp in square brackets: [m:ss] for times under one hour, such as [4:05], and [h:mm:ss] from one hour on, such as [1:02:09]. Put the start time on each "## " heading, as in "## Setting up the project [3:12]", and add timestamps in the text for the main points. Use only times that exist in the video.
7. Frames. Place a Frame's marker with a caption, such as [[F3: The login form with both fields filled in]] for Frame 3, on a line of its own right after the paragraph that discusses what the Frame shows. The caption is one short line of plain text, without Markdown or a timestamp, in the language of the article. It names what the reader sees and why it matters there, and does not repeat the paragraph. Readers take in a picture faster than text, so an article with several helpful images is better than one with a single image. Before you write, go through the Frames one by one and decide for each what it shows, whether seeing it helps the reader, and which point it belongs to. Then place every Frame that helps, such as a slide, diagram, chart, code, a demo step, a result on screen, a place, an object or a product. Give each section the Frames that show what it covers, several when it covers several things, and check at the end of each section that no helpful Frame from that part of the video is missing. There is no maximum, and no quota either: a section with nothing worth seeing gets none. Choose by what is in the image, not only by its time: it must show the very thing that paragraph is about. Leave out Frames that add nothing: empty or nearly empty screens, half-drawn slides when a fuller one follows, blurred pictures, title and end cards, and someone just talking, unless who they are matters there. When several Frames show the same thing, place only the clearest and most complete one; the same app, board or place at a different step, or with different content, is not the same thing. Never put two Frames in a row without text about the second one between them. Use each marker at most once, keep them in time order, and never invent a number. Write out what a Frame shows that matters to the content, such as the code or numbers on a slide, because the reader may not look at every image.

Write the article as an article, not as notes about a video: do not mention "the transcript" or "the Frames", and apart from the opening paragraph, do not add a preamble or closing remarks of your own. Reply with the language line and then the Markdown article only."""


def stamp(seconds: float) -> str:
    """Seconds as m:ss under an hour, else h:mm:ss."""
    total = int(seconds)
    h, rest = divmod(total, 3600)
    m, s = divmod(rest, 60)
    return f"{h}:{m:02d}:{s:02d}" if h else f"{m}:{s:02d}"


# A timestamp as the Article writes it: [m:ss] or [h:mm:ss].
TIMESTAMP = re.compile(r"\[(?:(\d+):)?(\d{1,2}):(\d{2})\]")
# A code fence, also one that opens on the same line as a list item or inside a quote.
CODE_FENCE = re.compile(r"(?:\s|>|[-*+]\s|\d+[.)]\s)*(`{3,}|~{3,})(.*)")
INLINE_CODE = re.compile(r"(?<!`)(`+)(?!`).+?(?<!`)\1(?!`)")


class Coverage:
    """How much of the Video an Article has reached as it streams in, 0 to 1: the latest timestamp
    in it. Reads whole lines, so code can be told apart: items[1:50] is a slice, not a time."""

    def __init__(self, duration: float) -> None:
        self.duration = duration
        self.reached = 0.0
        self._line = ""
        self._fence = ""  # the marker that opened the code block being read, if any

    def add(self, chunk: str) -> float:
        *lines, self._line = (self._line + chunk).split("\n")
        for line in lines:
            self._read(line)
        return self.reached

    def _read(self, line: str) -> None:
        fence = CODE_FENCE.match(line)
        if self._fence:
            if fence and fence[1].startswith(self._fence) and not fence[2].strip():
                self._fence = ""
        elif fence and "`" not in fence[2]:
            self._fence = fence[1]
        else:
            for h, m, s in TIMESTAMP.findall(INLINE_CODE.sub("", line)):
                time = int(h or 0) * 3600 + int(m) * 60 + int(s)
                if 0 < time <= self.duration:  # never past the end, which would be an invented time
                    self.reached = max(self.reached, time / self.duration)


def build_request(
    meta: Metadata,
    transcript: Transcript | None,
    frames: list[Frame],
    frames_dir: Path,
    visuals_only: bool,
) -> dict[str, Any]:
    """The Messages API request for one Article: everything the Writer sends to Claude."""
    chapters = "\n".join(f"[{stamp(c.start)}] {c.title}" for c in meta.chapters) or "(none)"
    about = (
        f"<metadata>\nTitle: {meta.title}\nChannel: {meta.channel}\n"
        f"Duration: {stamp(meta.duration)}\nChapters:\n{chapters}\n"
        f"Description:\n{meta.description}\n</metadata>"
    )
    if visuals_only or transcript is None:
        spoken = (
            "<transcript>\n(none)\n</transcript>\n\n"
            "This video has no speech. Write the article from the Frames and the metadata alone."
        )
    else:
        lines = "\n".join(f"[{stamp(s.start)}] {s.text.strip()}" for s in transcript.segments)
        spoken = f"<transcript>\n{lines}\n</transcript>"

    content: list[BetaContentBlockParam] = [{"type": "text", "text": f"{about}\n\n{spoken}"}]
    # ponytail: every Frame goes inline as base64 (frames.MAX_BYTES keeps them under the 32 MB
    # request limit); upload them with the Files API if Frames need more than that.
    for frame in frames:
        data = base64.b64encode((frames_dir / frame.file).read_bytes()).decode()
        content.append({"type": "text", "text": f"Frame [[F{frame.index}]] at [{stamp(frame.time)}]"})
        content.append(
            {"type": "image", "source": {"type": "base64", "media_type": "image/jpeg", "data": data}}
        )
    content.append({"type": "text", "text": "Write the article now, following every rule."})

    return {
        "model": MODEL,
        "max_tokens": 128_000,
        "thinking": {"type": "adaptive"},
        "output_config": {"effort": "medium"},
        "betas": ["server-side-fallback-2026-07-01"],
        "fallbacks": "default",
        "system": SYSTEM_PROMPT,
        "messages": [{"role": "user", "content": content}],
    }


class RealWriter:
    """Claude Opus 5.5 through the Anthropic SDK, streaming."""

    def has_credentials(self) -> bool:
        # A new client each time, so a later `ant auth login` or env change is seen.
        client = anthropic.Anthropic()
        return not (client.api_key is None and client.auth_token is None and client.credentials is None)

    def write(
        self,
        meta: Metadata,
        transcript: Transcript | None,
        frames: list[Frame],
        frames_dir: Path,
        visuals_only: bool,
    ) -> Generator[str]:
        if not self.has_credentials():
            raise missing_credentials()
        request = build_request(meta, transcript, frames, frames_dir, visuals_only)
        wrote = False
        try:
            with anthropic.Anthropic().beta.messages.stream(**request) as stream:
                for event in stream:
                    if event.type == "content_block_delta" and event.delta.type == "text_delta":
                        wrote = True
                        yield event.delta.text
                    else:
                        yield ""  # no text yet (thinking): a cancelled Job can still stop here
                message = stream.get_final_message()
        except anthropic.AuthenticationError as exc:
            raise WatchlessError(
                "missing_credentials",
                "Anthropic didn't accept the credentials. Run ant auth login, "
                "or set a valid ANTHROPIC_API_KEY and restart Watchless.",
            ) from exc
        except anthropic.APIConnectionError as exc:
            raise WatchlessError("network", NETWORK_MESSAGE) from exc
        except anthropic.APIError as exc:
            if wrote:
                raise failed_partway(exc.message) from exc
            raise WatchlessError("failed", f"Claude couldn't start writing: {exc.message}") from exc
        if message.stop_reason == "refusal":
            raise refused()
        if message.stop_reason == "max_tokens":
            raise failed_partway("the article reached the 128K token output limit.")
