"""Clearly fictional safe-point examples for local demonstration only."""

from datetime import datetime, timezone

DEMO_SAFE_POINTS = [
    {
        "id": "demo-point-001",
        "name": "Demo Community Hub North",
        "address": "Fictional address — demo data only",
        "facilities": ["demo facility information unavailable"],
        "operating_hours": None,
        "verification_status": "demo_unverified",
        "availability_status": "unknown",
        "last_verified_at": None,
        "is_demo": True,
        "notice": "Fictional example. Not a real location and not verified as safe.",
    },
    {
        "id": "demo-point-002",
        "name": "Demo Transit Waiting Area East",
        "address": "Fictional address — demo data only",
        "facilities": ["demo facility information unavailable"],
        "operating_hours": None,
        "verification_status": "demo_unverified",
        "availability_status": "unknown",
        "last_verified_at": None,
        "is_demo": True,
        "notice": "Fictional example. Not a real location and not verified as safe.",
    },
]


def list_safe_points() -> dict[str, object]:
    return {
        "items": DEMO_SAFE_POINTS,
        "data_mode": "demo",
        "notice": "These fictional demo entries do not identify real places and are not verified safe locations.",
        "source": "Static local demonstration fixture",
        "retrieved_at": datetime.now(timezone.utc).isoformat(),
    }
