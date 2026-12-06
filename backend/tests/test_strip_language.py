"""strip_language: the Writer's language line never reaches the Article, however it is chunked."""

from collections.abc import Generator

import pytest

from watchless.writer import strip_language


def run(*chunks: str) -> tuple[list[str], str]:
    def stream() -> Generator[str]:
        yield from chunks

    found: list[str] = []
    return found, "".join(strip_language(stream(), found.append))


@pytest.mark.parametrize(
    "chunks",
    [
        ["<!-- language: en -->\n", "# Title\n", "Body"],
        ["\n", "<!-- language: en -->\n# Title\nBody"],
        ["\n\n  ", "<!-- language: en -->", "\n# Title\n", "Body"],
        ["<!-- lang", "uage: e", "n --", ">\n# Title\nBody"],
        ["<!-- language: en -->\n# Title\nBody"],
    ],
)
def test_the_language_line_is_removed(chunks: list[str]) -> None:
    found, text = run(*chunks)
    assert found == ["en"]
    assert text == "# Title\nBody"


def test_text_without_a_language_line_passes_through_whole() -> None:
    assert run("\n", "# Title\n", "Body") == ([], "\n# Title\nBody")
    assert run("# Title\nBody") == ([], "# Title\nBody")


def test_a_stream_of_only_whitespace_passes_through() -> None:
    assert run("\n", " ") == ([], "\n ")
