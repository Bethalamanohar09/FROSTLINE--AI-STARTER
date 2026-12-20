"""HTTP API routing shared by Lambda and the local development server."""

import base64
import json
import logging
from typing import Any

from app.models.errors import ApiError
from app.services.auth_service import authenticate_request
from app.models.requests import parse_json_object, validate_coordinates, validate_journey_status, validate_location_query
from app.models.responses import response
from app.services.journey_service import create_journey, get_journey, list_journeys, update_journey_status
from app.services.journey_store import JourneyStore, configured_journey_store
from app.services.risk_service import assess_risk
from app.services.safe_points_service import list_safe_points
from app.services.weather_provider import get_weather, search_locations

logger = logging.getLogger(__name__)
logger.setLevel(logging.INFO)


def handle_event(event: dict[str, Any], store: JourneyStore | None = None) -> dict[str, Any]:
    method, path = _request_route(event)
    if method == "OPTIONS":
        return response(204, {})
    try:
        if method == "GET" and path == "/health":
            return response(200, {"status": "ok", "service": "frostline-api"})
        if method == "GET" and path == "/locations/search":
            authenticate_request(event)
            query_params = event.get("queryStringParameters") or {}
            query = validate_location_query(query_params.get("q"))
            return response(200, {"data": search_locations(query)})
        if method == "GET" and path == "/weather":
            authenticate_request(event)
            query_params = event.get("queryStringParameters") or {}
            latitude, longitude = validate_coordinates(query_params.get("latitude"), query_params.get("longitude"))
            return response(200, {"data": get_weather(latitude, longitude)})
        if method == "POST" and path == "/risk":
            authenticate_request(event)
            body = _body(event)
            latitude, longitude = validate_coordinates(body.get("latitude"), body.get("longitude"))
            try:
                weather = get_weather(latitude, longitude)
            except ApiError as error:
                if error.status_code != 503:
                    raise
                weather = None
            return response(200, {"data": assess_risk(weather)})
        if method == "POST" and path == "/journeys":
            principal = authenticate_request(event)
            journey = create_journey(_body(event), store or configured_journey_store(), principal.subject)
            return response(201, {"data": journey})
        if path == "/journeys" and method == "GET":
            principal = authenticate_request(event)
            params = event.get("queryStringParameters") or {}
            cursor = params.get("cursor")
            if cursor is not None and (not isinstance(cursor, str) or len(cursor) > 1024):
                raise ApiError(400, "invalid_cursor", "The journey page cursor is invalid.")
            return response(200, {"data": list_journeys(store or configured_journey_store(), principal.subject, cursor)})
        journey_id = _journey_id_from_path(path)
        if journey_id is not None and method == "GET":
            principal = authenticate_request(event)
            return response(200, {"data": get_journey(store or configured_journey_store(), principal.subject, journey_id)})
        if journey_id is not None and method == "PATCH":
            principal = authenticate_request(event)
            status = validate_journey_status(_body(event))
            journey = update_journey_status(store or configured_journey_store(), principal.subject, journey_id, status)
            return response(200, {"data": journey})
        if method == "GET" and path == "/safe-points":
            return response(200, {"data": list_safe_points()})
        if path not in {"/health", "/locations/search", "/weather", "/risk", "/journeys", "/safe-points"} and _journey_id_from_path(path) is None:
            raise ApiError(404, "not_found", "The requested endpoint does not exist.")
        raise ApiError(405, "method_not_allowed", "The HTTP method is not allowed for this endpoint.")
    except ApiError as error:
        return response(error.status_code, {"error": {"code": error.code, "message": error.message}})
    except Exception:
        logger.exception("Unhandled API error", extra={"path": path, "method": method})
        return response(500, {"error": {"code": "internal_error", "message": "An unexpected server error occurred."}})


def _request_route(event: dict[str, Any]) -> tuple[str, str]:
    method = event.get("httpMethod") or event.get("requestContext", {}).get("http", {}).get("method") or ""
    path = event.get("path") or event.get("rawPath") or "/"
    return str(method).upper(), "/" + str(path).strip("/") if str(path).strip("/") else "/"


def _journey_id_from_path(path: str) -> str | None:
    segments = path.strip("/").split("/")
    return segments[1] if len(segments) == 2 and segments[0] == "journeys" else None


def _body(event: dict[str, Any]) -> dict[str, Any]:
    raw = event.get("body")
    if event.get("isBase64Encoded") and raw:
        try:
            raw = base64.b64decode(raw, validate=True).decode("utf-8")
        except (ValueError, UnicodeDecodeError):
            raise ApiError(400, "invalid_body_encoding", "Request body encoding is invalid.") from None
    return parse_json_object(raw)


def local_event(method: str, path: str, body: str | None = None, headers: dict[str, str] | None = None, query: dict[str, str] | None = None) -> dict[str, Any]:
    """Build an API Gateway-compatible event for local HTTP requests."""
    return {"httpMethod": method, "path": path, "body": body, "headers": headers or {}, "queryStringParameters": query or {}}
