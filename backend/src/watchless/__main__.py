"""Starts Watchless. Settings come from the environment, read once at start:

WATCHLESS_ADAPTERS  real (default) or fake: which Video source, Transcriber and Writer to use
WATCHLESS_PORT      default 8765
WATCHLESS_LIBRARY   default <repo>/library
WATCHLESS_STATIC    the built page, default <repo>/frontend/dist

With the fake adapters, WATCHLESS_FAKE_CREDENTIALS=missing makes Anthropic credentials missing.
"""

import os
from pathlib import Path

import uvicorn

from watchless.app import create_app

REPO = Path(__file__).resolve().parents[3]


def main() -> None:
    env = os.environ.get
    app = create_app(
        library=Path(env("WATCHLESS_LIBRARY", REPO / "library")),
        adapters=env("WATCHLESS_ADAPTERS", "real"),
        static=Path(env("WATCHLESS_STATIC", REPO / "frontend" / "dist")),
    )
    uvicorn.run(app, host="127.0.0.1", port=int(env("WATCHLESS_PORT", "8765")))


if __name__ == "__main__":
    main()
