"""Journey creation use case."""

from datetime import datetime, timezone
from typing import Any
from uuid import UUID, uuid4

from app.models.errors import ApiError
from app.models.requests import validate_journey_request
from app.services.journey_store import JourneyStore


def create_journey(payload: dict[str, Any], store: JourneyStore, owner_id: str) -> dict[str, Any]:
    fields = validate_journey_request(payload)
    journey = {
        "journey_id": str(uuid4()),
        "owner_id": owner_id,
        **fields,
        "status": "planned",
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    store.create(journey)
    return _public_journey(journey)


def list_journeys(store: JourneyStore, owner_id: str, cursor: str | None = None) -> dict[str, Any]:
    items, next_cursor = store.list_for_owner(owner_id, limit=100, cursor=cursor)
    return {"items": [_public_journey(item) for item in items], "next_cursor": next_cursor}


def get_journey(store: JourneyStore, owner_id: str, journey_id: str) -> dict[str, Any]:
    journey = store.get_for_owner(owner_id, _validated_id(journey_id))
    if journey is None:
        raise ApiError(404, "journey_not_found", "The requested journey was not found.")
    return _public_journey(journey)


def update_journey_status(store: JourneyStore, owner_id: str, journey_id: str, status: str) -> dict[str, Any]:
    journey = store.update_status(owner_id, _validated_id(journey_id), status, datetime.now(timezone.utc).isoformat())
    if journey is None:
        raise ApiError(409, "journey_status_conflict", "This journey is unavailable to update or is no longer planned.")
    return _public_journey(journey)


def _validated_id(value: str) -> str:
    try:
        parsed = UUID(value)
    except (ValueError, AttributeError):
        raise ApiError(400, "validation_error", "journey_id must be a valid UUID.") from None
    return str(parsed)


def _public_journey(journey: dict[str, Any]) -> dict[str, Any]:
    return {key: value for key, value in journey.items() if key != "owner_id"}
