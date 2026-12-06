"""Runs the real server, with the fake adapters, on a free port per test."""

import socket
import threading
import time
from collections.abc import Generator, Iterator
from contextlib import contextmanager
from dataclasses import dataclass
from pathlib import Path

import httpx
import pytest
import uvicorn

from watchless.adapters import Adapters
from watchless.app import create_app


@dataclass
class Server:
    url: str
    library: Path


@pytest.fixture
def adapters() -> str | Adapters:
    """Override in a test module to pick a fake scenario."""
    return "fake"


@contextmanager
def serve(library: Path, adapters: str | Adapters = "fake") -> Generator[Server]:
    """The server on a free port until the block ends; leaving it is a server stop."""
    app = create_app(library=library, adapters=adapters)
    sock = socket.socket()
    sock.bind(("127.0.0.1", 0))
    port = sock.getsockname()[1]
    uv = uvicorn.Server(uvicorn.Config(app, log_level="warning"))
    thread = threading.Thread(target=uv.run, kwargs={"sockets": [sock]}, daemon=True)
    thread.start()
    while not uv.started:
        time.sleep(0.01)
    try:
        yield Server(url=f"http://127.0.0.1:{port}", library=library)
    finally:
        uv.should_exit = True
        thread.join(5)
        sock.close()


@pytest.fixture
def server(tmp_path: Path, adapters: str | Adapters) -> Iterator[Server]:
    with serve(tmp_path / "library", adapters) as running:
        yield running


@pytest.fixture
def client(server: Server) -> Iterator[httpx.Client]:
    with httpx.Client(base_url=server.url, timeout=10) as c:
        yield c
