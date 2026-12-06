class WatchlessError(Exception):
    """A failure the user is told about: a stable code, a plain message and an HTTP status."""

    def __init__(self, code: str, message: str, status: int = 500) -> None:
        super().__init__(message)
        self.code = code
        self.message = message
        self.status = status
