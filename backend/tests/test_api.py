"""Unit tests for the Lambda-compatible API."""

import json

import pytest

from app.handlers.api import handle_event
from app.lambda_handler import lambda_handler
from app.services.journey_store import InMemoryJourneyStore


@pytest.fixture(autouse=True)
def local_development_auth(monkeypatch):
    monkeypatch.setenv("AUTH_MODE", "development")
    monkeypatch.setenv("JOURNEYS_STORE", "memory")


def call(method: str, path: str, body: dict | None = None, store=None, query: dict | None = None):
    is_journey_route = path == "/journeys" or path.startswith("/journeys/")
    headers = {"Authorization": "Bearer local-dev:test-user"} if is_journey_route or path in {"/risk", "/weather", "/locations/search"} else {}
    return handle_event(
        {"httpMethod": method, "path": path, "body": json.dumps(body) if body is not None else None, "headers": headers, "queryStringParameters": query or {}},
        store,
    )


def payload(result):
    return json.loads(result["body"])


def test_health_returns_ok():
    result = call("GET", "/health")
    assert result["statusCode"] == 200
    assert payload(result)["status"] == "ok"


def test_lambda_entry_point_routes_api_gateway_event():
    result = lambda_handler({"httpMethod": "GET", "path": "/health"}, None)
    assert result["statusCode"] == 200
    assert payload(result)["service"] == "frostline-api"


def test_risk_withholds_score_when_transport_and_handoff_evidence_are_missing(monkeypatch):
    weather = {"source": "Open-Meteo Forecast API", "current": {"visibility_m": 4800, "visibility_m_unit": "m", "classification": "model_forecast", "time": "2026-12-20T12:00"}}
    monkeypatch.setattr("app.handlers.api.get_weather", lambda latitude, longitude: weather)
    result = call("POST", "/risk", {"latitude": 17.385, "longitude": 78.486})
    data = payload(result)["data"]
    assert result["statusCode"] == 200
    assert data["score"] is None
    assert data["risk_level"] is None
    assert data["assessment_status"] == "incomplete"
    assert data["validated_prediction"] is False
    assert data["evidence_completeness"] == {"available_factors": 1, "required_factors": 4, "fraction": 0.25}
    assert data["factors"][0]["value"] == 4800
    assert data["factors"][0]["classification"] == "model_forecast"
    assert data["missing_factors"] == ["Transport disruption", "Verified waiting point", "Community report freshness"]


def test_risk_provider_outage_returns_incomplete_assessment_without_failing(monkeypatch):
    from app.models.errors import ApiError

    def unavailable(_latitude, _longitude):
        raise ApiError(503, "weather_unavailable", "Weather information is temporarily unavailable.")

    monkeypatch.setattr("app.handlers.api.get_weather", unavailable)
    result = call("POST", "/risk", {"latitude": 17.385, "longitude": 78.486})
    data = payload(result)["data"]
    assert result["statusCode"] == 200
    assert data["score"] is None
    assert data["evidence_completeness"]["available_factors"] == 0
    assert data["missing_factors"] == ["Visibility", "Transport disruption", "Verified waiting point", "Community report freshness"]


def test_cors_origin_can_be_configured(monkeypatch):
    monkeypatch.setenv("CORS_ALLOWED_ORIGIN", "http://127.0.0.1:5173")
    assert call("GET", "/health")["headers"]["Access-Control-Allow-Origin"] == "http://127.0.0.1:5173"


@pytest.mark.parametrize("body", [None, {}, {"latitude": 91, "longitude": 0}, {"latitude": 17, "longitude": float("nan")}, {"latitude": True, "longitude": 78}])
def test_risk_rejects_invalid_coordinates(body):
    result = call("POST", "/risk", body)
    assert result["statusCode"] == 400
    assert "error" in payload(result)


def test_location_search_requires_valid_query_and_returns_provider_source(monkeypatch):
    data = {"items": [], "source": "Open-Meteo Geocoding API / GeoNames", "attribution": "Location data based on GeoNames (CC BY).", "license": "CC BY"}
    monkeypatch.setattr("app.handlers.api.search_locations", lambda query: data)
    result = call("GET", "/locations/search", query={"q": "Hyderabad, Telangana"})
    assert result["statusCode"] == 200
    assert payload(result)["data"]["source"] == "Open-Meteo Geocoding API / GeoNames"


@pytest.mark.parametrize("query", [{}, {"q": " "}, {"q": "H"}, {"q": "x" * 101}])
def test_location_search_rejects_invalid_query(query):
    assert call("GET", "/locations/search", query=query)["statusCode"] == 400


def test_weather_route_validates_coordinates_and_returns_forecast(monkeypatch):
    weather = {"status": "available", "provider": "Open-Meteo", "current": {"visibility_m": None}, "retrieved_at": "2026-12-20T12:00:00+00:00"}
    monkeypatch.setattr("app.handlers.api.get_weather", lambda latitude, longitude: weather)
    result = call("GET", "/weather", query={"latitude": "17.385", "longitude": "78.486"})
    assert result["statusCode"] == 200
    assert payload(result)["data"] == weather


def test_weather_route_rejects_invalid_coordinate_query():
    assert call("GET", "/weather", query={"latitude": "91", "longitude": "78"})["statusCode"] == 400


def test_location_search_provider_outage_is_a_consistent_503(monkeypatch):
    from app.models.errors import ApiError

    monkeypatch.setattr("app.handlers.api.search_locations", lambda _query: (_ for _ in ()).throw(ApiError(503, "location_search_unavailable", "Location search is temporarily unavailable.")))
    result = call("GET", "/locations/search", query={"q": "Hyderabad"})
    assert result["statusCode"] == 503
    assert payload(result)["error"]["code"] == "location_search_unavailable"


def test_create_journey_persists_to_injected_store():
    store = InMemoryJourneyStore()
    result = call("POST", "/journeys", {
        "origin": "Campus", "destination": "Home", "departure_at": "2026-12-17T21:00:00+05:30",
    }, store)
    data = payload(result)["data"]
    assert result["statusCode"] == 201
    assert data["status"] == "planned"
    assert "owner_id" not in data
    assert ("local:test-user", data["journey_id"]) in store.items


def test_journey_list_and_retrieve_are_scoped_to_authenticated_owner():
    store = InMemoryJourneyStore()
    journey = payload(call("POST", "/journeys", {
        "origin": "A", "destination": "B", "departure_at": "2026-12-17T21:00:00+05:30",
    }, store))["data"]
    listed = payload(call("GET", "/journeys", store=store))["data"]
    assert [item["journey_id"] for item in listed["items"]] == [journey["journey_id"]]
    assert listed["next_cursor"] is None
    retrieved = call("GET", f"/journeys/{journey['journey_id']}", store=store)
    assert payload(retrieved)["data"] == journey

    other_user_event = {
        "httpMethod": "GET", "path": f"/journeys/{journey['journey_id']}",
        "headers": {"Authorization": "Bearer local-dev:other-user"},
    }
    denied = handle_event(other_user_event, store)
    assert denied["statusCode"] == 404
    assert call("GET", "/journeys", store=InMemoryJourneyStore())["statusCode"] == 200


def test_journey_status_can_only_be_updated_from_planned():
    store = InMemoryJourneyStore()
    journey = payload(call("POST", "/journeys", {
        "origin": "A", "destination": "B", "departure_at": "2026-12-17T21:00:00+05:30",
    }, store))["data"]
    updated = call("PATCH", f"/journeys/{journey['journey_id']}", {"status": "completed"}, store)
    assert updated["statusCode"] == 200
    assert payload(updated)["data"]["status"] == "completed"
    conflict = call("PATCH", f"/journeys/{journey['journey_id']}", {"status": "cancelled"}, store)
    assert conflict["statusCode"] == 409


@pytest.mark.parametrize(("method", "path", "body"), [
    ("GET", "/journeys", None),
    ("GET", "/journeys/0cc175b9-c0f1-4a83-bd0d-4c0a00000000", None),
    ("PATCH", "/journeys/0cc175b9-c0f1-4a83-bd0d-4c0a00000000", {"status": "cancelled"}),
])
def test_journey_reads_and_updates_require_authentication(method, path, body):
    event = {"httpMethod": method, "path": path, "body": json.dumps(body) if body else None}
    assert handle_event(event, InMemoryJourneyStore())["statusCode"] == 401


def test_journey_storage_fails_closed_when_not_configured(monkeypatch):
    monkeypatch.delenv("JOURNEYS_STORE", raising=False)
    monkeypatch.delenv("JOURNEYS_TABLE", raising=False)
    result = call("POST", "/journeys", {
        "origin": "A", "destination": "B", "departure_at": "2026-12-17T21:00:00+05:30",
    })
    assert result["statusCode"] == 503
    assert payload(result)["error"]["code"] == "journey_storage_unavailable"


@pytest.mark.parametrize("departure", ["tomorrow", "2026-12-17T21:00:00"])
def test_create_journey_rejects_invalid_or_timezone_free_date(departure):
    result = call("POST", "/journeys", {
        "origin": "Campus", "destination": "Home", "departure_at": departure,
    })
    assert result["statusCode"] == 400


def test_create_journey_accepts_transport_mode():
    result = call("POST", "/journeys", {
        "origin": "Campus", "destination": "Home", "departure_at": "2026-12-17T21:00:00+05:30", "transport_type": "bus",
    })
    assert result["statusCode"] == 201
    assert payload(result)["data"]["transport_type"] == "bus"


def test_safe_points_are_explicitly_fictional_and_unverified():
    result = call("GET", "/safe-points")
    points = payload(result)["data"]["items"]
    assert result["statusCode"] == 200
    assert points
    assert all(point["is_demo"] for point in points)
    assert all(point["verification_status"] == "demo_unverified" for point in points)
    assert all("Fictional example" in point["notice"] for point in points)
    result_data = payload(result)["data"]
    assert result_data["source"] == "Static local demonstration fixture"
    assert result_data["retrieved_at"]


def test_unknown_route_and_wrong_method_have_consistent_errors():
    assert call("GET", "/missing")["statusCode"] == 404
    result = call("POST", "/health", {})
    assert result["statusCode"] == 405
    assert payload(result)["error"]["code"] == "method_not_allowed"


def test_journey_creation_requires_a_development_bearer_token():
    result = handle_event({
        "httpMethod": "POST", "path": "/journeys",
        "body": json.dumps({"origin": "Campus", "destination": "Home", "departure_at": "2026-12-17T21:00:00+05:30"}),
    })
    assert result["statusCode"] == 401


def test_invalid_json_is_handled_without_server_error():
    result = handle_event({"httpMethod": "POST", "path": "/risk", "body": "{", "headers": {"Authorization": "Bearer local-dev:test-user"}})
    assert result["statusCode"] == 400
    assert payload(result)["error"]["code"] == "invalid_json"


def test_weather_and_risk_endpoints_require_authentication():
    assert handle_event({"httpMethod": "POST", "path": "/risk", "body": json.dumps({"latitude": 17, "longitude": 78})})["statusCode"] == 401
    assert handle_event({"httpMethod": "GET", "path": "/weather", "queryStringParameters": {"latitude": "17", "longitude": "78"}})["statusCode"] == 401


def test_preflight_returns_cors_headers_without_a_response_body():
    result = call("OPTIONS", "/risk")
    assert result["statusCode"] == 204
    assert result["body"] == ""
    assert result["headers"]["Access-Control-Allow-Origin"] == "http://localhost:5173"
