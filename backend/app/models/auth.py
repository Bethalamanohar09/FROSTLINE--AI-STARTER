"""Verified backend caller identity."""

from dataclasses import dataclass


@dataclass(frozen=True)
class Principal:
    subject: str
    groups: tuple[str, ...] = ()
    authentication_mode: str = "cognito"
