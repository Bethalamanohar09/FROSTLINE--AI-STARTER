"""Parsing and validation for public API request payloads."""

from datetime import datetime
from math import isfinite
from typing import Any

from app.models.errors import ApiError


def parse_json_object(raw_body: str | None) -> dict[str, Any]:
    import json

    if not raw_body:
        raise ApiError(400, "invalid_request", "A JSON request body is required.")
    if len(raw_body.encode("utf-8")) > 16_384:
        raise ApiError(413, "payload_too_large", "Request body must be 16 KB or smaller.")
    try:
        payload = json.loads(raw_body)
    except (json.JSONDecodeError, UnicodeDecodeError):
        raise ApiError(400, "invalid_json", "Request body must contain valid JSON.") from None
    if not isinstance(payload, dict):
        raise ApiError(400, "invalid_request", "Request body must be a JSON object.")
    return payload


def validate_location_query(value: Any) -> str:
    if not isinstance(value, str):
        raise ApiError(400, "validation_error", "q must be a location search string.")
    query = value.strip()
    if len(query) < 2 or len(query) > 100 or any(ord(character) < 32 for character in query):
        raise ApiError(400, "validation_error", "q must contain 2 to 100 printable characters.")
    return query


def validate_coordinates(latitude: Any, longitude: Any) -> tuple[float, float]:
    if isinstance(latitude, bool) or isinstance(longitude, bool):
        raise ApiError(400, "validation_error", "latitude and longitude must be valid numbers.")
    try:
        lat = float(latitude)
        lon = float(longitude)
    except (TypeError, ValueError, OverflowError):
        raise ApiError(400, "validation_error", "latitude and longitude must be valid numbers.") from None
    if not isfinite(lat) or not isfinite(lon) or not -90 <= lat <= 90 or not -180 <= lon <= 180:
        raise ApiError(400, "validation_error", "latitude must be between -90 and 90 and longitude between -180 and 180.")
    return lat, lon


def validate_journey_request(payload: dict[str, Any]) -> dict[str, str]:
    fields = ("origin", "destination", "departure_at")
    result: dict[str, str] = {}
    for field in fields:
        value = payload.get(field)
        if not isinstance(value, str) or not value.strip():
            raise ApiError(400, "validation_error", f"{field} is required and must be a non-empty string.")
        result[field] = value.strip()
    for field, limit in (("origin", 200), ("destination", 200)):
        if len(result[field]) > limit:
            raise ApiError(400, "validation_error", f"{field} must be {limit} characters or fewer.")
    try:
        departure = datetime.fromisoformat(result["departure_at"].replace("Z", "+00:00"))
    except ValueError:
        raise ApiError(400, "validation_error", "departure_at must be an ISO 8601 date-time.") from None
    if departure.tzinfo is None or departure.utcoffset() is None:
        raise ApiError(400, "validation_error", "departure_at must include a timezone offset.")
    result["departure_at"] = departure.isoformat()
    transport_type = payload.get("transport_type", "unspecified")
    if not isinstance(transport_type, str) or transport_type not in {"walk", "bus", "train", "car", "other", "unspecified"}:
        raise ApiError(400, "validation_error", "transport_type must be walk, bus, train, car, other, or unspecified.")
    result["transport_type"] = transport_type
    notes = payload.get("notes", "")
    if not isinstance(notes, str) or len(notes) > 500:
        raise ApiError(400, "validation_error", "notes must be a string of 500 characters or fewer.")
    result["notes"] = notes.strip()
    return result


def validate_journey_status(payload: dict[str, Any]) -> str:
    status = payload.get("status")
    if set(payload) != {"status"} or not isinstance(status, str) or status not in {"completed", "cancelled"}:
        raise ApiError(400, "validation_error", "status must be either completed or cancelled.")
    return status
