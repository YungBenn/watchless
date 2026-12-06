import re
from urllib.parse import parse_qs, urlparse

_ID = re.compile(r"^[A-Za-z0-9_-]{11}$")


def parse_video_id(url: str) -> str | None:
    """Turns a YouTube URL into its video id, or None when it is not one."""
    # ponytail: watch and youtu.be forms only; ticket 02 adds Shorts and the rest.
    parsed = urlparse(url.strip())
    host = (parsed.hostname or "").removeprefix("www.").removeprefix("m.")
    if host == "youtu.be":
        candidate = parsed.path.lstrip("/")
    elif host == "youtube.com" and parsed.path == "/watch":
        candidate = parse_qs(parsed.query).get("v", [""])[0]
    else:
        return None
    return candidate if _ID.match(candidate) else None
