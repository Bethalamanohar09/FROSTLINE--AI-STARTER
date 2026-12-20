"""Mocked unit tests for the Open-Meteo provider; no live provider calls are made."""

import socket
from datetime import datetime, timezone
from urllib.error import URLError

import pytest

from app.models.errors import ApiError
from app.services.risk_service import assess_risk
from app.services.weather_provider import (
    ATTRIBUTION,
    ATTRIBUTION_URL,
    CachedWeatherProvider,
    OpenMeteoProvider,
    WeatherProviderError,
    _normalize_forecast_for_test,
    get_weather,
)


NOW = datetime(2026, 12, 20, 12, 0, tzinfo=timezone.utc)


def forecast_payload(current_time="2026-12-20T12:00", include_visibility=True):
    current = {
        "time": current_time,
        "temperature_2m": 19.2,
        "relative_humidity_2m": 67,
        "precipitation": 0.1,
        "wind_speed_10m": 8.4,
        "weather_code": 45,
    }
    current_units = {"temperature_2m": "°C", "relative_humidity_2m": "%", "precipitation": "mm", "wind_speed_10m": "km/h", "weather_code": "wmo code"}
    hourly = {
        "time": ["2026-12-20T12:00", "2026-12-20T13:00"],
        "temperature_2m": [19.2, 20.0], "relative_humidity_2m": [67, 65],
        "precipitation": [0.1, 0.0], "precipitation_probability": [10, 0],
        "wind_speed_10m": [8.4, 9.0], "weather_code": [45, 2],
    }
    if include_visibility:
        current["visibility"] = 4800
        current_units["visibility"] = "m"
        hourly["visibility"] = [4800, 6500]
    return {
        "latitude": 17.38, "longitude": 78.49, "timezone": "Asia/Kolkata",
        "current": current, "current_units": current_units,
        "hourly": hourly, "hourly_units": {"temperature_2m": "°C", "visibility": "m"},
    }


def test_successful_mocked_provider_response_contains_values_source_attribution_and_forecast():
    provider = OpenMeteoProvider()
    provider._get_json = lambda _url, _operation: forecast_payload()  # type: ignore[method-assign]
    result = provider.get_weather(17.385, 78.486)
    assert result["provider"] == "Open-Meteo"
    assert result["source"] == "Open-Meteo Forecast API"
    assert result["attribution"] == ATTRIBUTION
    assert result["attribution_url"] == ATTRIBUTION_URL
    assert result["current"]["visibility_m"] == 4800
    assert result["current"]["temperature_c"] == 19.2
    assert result["current"]["classification"] == "model_forecast"
    assert "not a direct observation" in result["current"]["classification_note"]
    assert result["forecasts"][0]["time"] == "2026-12-20T12:00:00+05:30"


def test_missing_provider_fields_are_null_and_named_unavailable():
    provider = OpenMeteoProvider()
    provider._get_json = lambda _url, _operation: forecast_payload(include_visibility=False)  # type: ignore[method-assign]
    result = provider.get_weather(17.385, 78.486)
    assert result["current"]["visibility_m"] is None
    assert "visibility_m" in result["unavailable_fields"]


def test_stale_provider_timestamp_is_marked_stale():
    result = _normalize_forecast_for_test(forecast_payload("2026-12-20T14:30"), 17.385, 78.486, NOW)
    assert result["freshness"]["status"] == "stale"
    assert result["freshness"]["age_minutes"] == 180
    assert result["current"]["time"].endswith("+05:30")


def test_invalid_provider_timestamp_is_rejected():
    with pytest.raises(WeatherProviderError, match="invalid forecast timestamp"):
        _normalize_forecast_for_test(forecast_payload("not-a-time"), 17.385, 78.486, NOW)


@pytest.mark.parametrize("error", [socket.timeout(), URLError("offline")])
def test_provider_timeout_and_unavailable_are_normalized(monkeypatch, error):
    import app.services.weather_provider as module

    def fail(*_args, **_kwargs):
        raise error

    monkeypatch.setattr(module, "urlopen", fail)
    with pytest.raises(WeatherProviderError):
        OpenMeteoProvider(timeout_seconds=2)._get_json("https://example.invalid", "forecast")


def test_malformed_provider_shape_is_rejected():
    provider = OpenMeteoProvider()
    provider._get_json = lambda _url, _operation: {"current": []}  # type: ignore[method-assign]
    with pytest.raises(WeatherProviderError, match="omitted current forecast time"):
        provider.get_weather(17.385, 78.486)


def test_bounded_cache_reuses_response_and_expires_entries():
    class FakeProvider:
        def __init__(self):
            self.calls = 0

        def search_locations(self, _query):
            return []

        def get_weather(self, latitude, longitude):
            self.calls += 1
            return {"coordinates": [latitude, longitude], "retrieved_at": str(self.calls)}

    provider = FakeProvider()
    ticks = [0.0]
    cache = CachedWeatherProvider(provider, max_entries=2, ttl_seconds=10, clock=lambda: ticks[0])
    first = cache.get_weather(17.381, 78.482)
    second = cache.get_weather(17.384, 78.484)  # same rounded cache cell
    assert provider.calls == 1
    assert first == second
    ticks[0] = 11.0
    cache.get_weather(17.385, 78.486)
    assert provider.calls == 2
    cache.get_weather(18.0, 79.0)
    cache.get_weather(19.0, 80.0)
    assert len(cache._weather) == 2


def test_provider_failure_becomes_consistent_api_service_error():
    class FailedProvider:
        def get_weather(self, _latitude, _longitude):
            raise WeatherProviderError("private network detail")

        def search_locations(self, _query):
            raise WeatherProviderError("private network detail")

    with pytest.raises(ApiError) as error:
        get_weather(17.385, 78.486, FailedProvider())
    assert error.value.status_code == 503
    assert error.value.message == "Weather information is temporarily unavailable. Try again later."
    assert "private" not in error.value.message


def test_incomplete_assessment_suppresses_score_even_with_weather_visibility():
    assessment = assess_risk({"source": "Open-Meteo Forecast API", "current": {"visibility_m": 4800, "visibility_m_unit": "m", "classification": "model_forecast", "time": "2026-12-20T12:00"}}, now=NOW)
    assert assessment["assessment_status"] == "incomplete"
    assert assessment["score"] is None
    assert assessment["risk_level"] is None
    assert assessment["evidence_completeness"]["available_factors"] == 1
    assert assessment["design_weight_assumptions"] == {"visibility": 40, "transport_disruption": 25, "verified_waiting_point": 20, "community_report_freshness": 15}
    assert "not used to calculate a score" in assessment["weight_note"]


def test_weather_attribution_and_no_observation_claim_are_explicit():
    result = _normalize_forecast_for_test(forecast_payload(), 17.385, 78.486, NOW)
    assert "CC BY 4.0" in result["attribution"]
    assert result["data_classification"] == "model_forecast"
    assert result["current"]["classification"] == "model_forecast"
