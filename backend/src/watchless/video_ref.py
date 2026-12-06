import re
from urllib.parse import parse_qs, urlparse

_ID = re.compile(r"[A-Za-z0-9_-]{11}")
_HOSTS = {"youtube.com", "youtube-nocookie.com", "music.youtube.com"}
_PATH_FORMS = ("shorts", "embed", "live", "v")  # youtube.com/<form>/<id>


def is_video_id(value: str) -> bool:
    """Whether value is a YouTube video id: exactly 11 of A-Z, a-z, 0-9, _ and -."""
    return _ID.fullmatch(value) is not None


def parse_video_id(url: str) -> str | None:
    """Turns a YouTube URL into its video id, or None when it is not one."""
    url = url.strip()
    parsed = urlparse(url if "//" in url else f"https://{url}")
    if parsed.scheme not in ("http", "https"):
        return None
    host = (parsed.hostname or "").removeprefix("www.").removeprefix("m.")
    parts = [p for p in parsed.path.split("/") if p]
    if host == "youtu.be":
        candidate = parts[0] if parts else ""
    elif host in _HOSTS and parsed.path == "/watch":
        candidate = parse_qs(parsed.query).get("v", [""])[0]
    elif host in _HOSTS and len(parts) == 2 and parts[0] in _PATH_FORMS:
        candidate = parts[1]
    else:
        return None
    return candidate if is_video_id(candidate) else None
