"""Small, dependency-free API error model."""


class ApiError(Exception):
    """An expected client or service error with a safe public message."""

    def __init__(self, status_code: int, code: str, message: str) -> None:
        super().__init__(message)
        self.status_code = status_code
        self.code = code
        self.message = message
