"""Provider contract and Open-Meteo adapter for explicitly requested weather."""

from __future__ import annotations

import json
import logging
import math
import os
import socket
import time
from collections import OrderedDict
from copy import deepcopy
from datetime import datetime, timezone
from typing import Any, Protocol
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import Request, urlopen
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from app.models.errors import ApiError

logger = logging.getLogger(__name__)

FORECAST_URL = "https://api.open-meteo.com/v1/forecast"
GEOCODING_URL = "https://geocoding-api.open-meteo.com/v1/search"
ATTRIBUTION = "Weather data by Open-Meteo.com, licensed under CC BY 4.0."
ATTRIBUTION_URL = "https://creativecommons.org/licenses/by/4.0/"
PROVIDER_TERMS_URL = "https://open-meteo.com/en/terms"
GEOCODING_ATTRIBUTION = "Location data based on GeoNames (CC BY)."
GEOCODING_ATTRIBUTION_URL = "https://www.geonames.org/"
GEOCODING_LICENSE_URL = "https://creativecommons.org/licenses/by/4.0/"


class WeatherProvider(Protocol):
    """Replaceable weather/location provider interface used by the app."""

    def search_locations(self, query: str) -> list[dict[str, Any]]: ...

    def get_weather(self, latitude: float, longitude: float) -> dict[str, Any]: ...


class WeatherProviderError(Exception):
    """Provider timeout, network, HTTP or response-format failure."""


class OpenMeteoProvider:
    """Open-Meteo adapter. Free endpoint is only suitable for non-commercial use."""

    def __init__(self, timeout_seconds: float | None = None) -> None:
        if timeout_seconds is None:
            try:
                configured_timeout = float(os.getenv("WEATHER_HTTP_TIMEOUT_SECONDS", "4"))
            except ValueError:
                configured_timeout = 4.0
        else:
            configured_timeout = timeout_seconds
        if not math.isfinite(configured_timeout):
            configured_timeout = 4.0
        self.timeout_seconds = min(max(configured_timeout, 1.0), 8.0)

    def search_locations(self, query: str) -> list[dict[str, Any]]:
        url = f"{GEOCODING_URL}?{urlencode({'name': query, 'count': 8, 'language': 'en', 'countryCode': 'IN'})}"
        payload = self._get_json(url, "geocoding")
        results = payload.get("results", [])
        if results is None:
            return []
        if not isinstance(results, list):
            raise WeatherProviderError("Geocoding response has an invalid results field.")

        items: list[dict[str, Any]] = []
        for item in results:
            if not isinstance(item, dict):
                continue
            latitude = _finite_number(item.get("latitude"))
            longitude = _finite_number(item.get("longitude"))
            name = item.get("name")
            country_code = item.get("country_code")
            result_id = item.get("id")
            if latitude is None or longitude is None or not isinstance(name, str) or not isinstance(result_id, int):
                continue
            if not (-90 <= latitude <= 90 and -180 <= longitude <= 180):
                continue
            if country_code != "IN":
                continue
            items.append({
                "id": str(result_id),
                "name": name,
                "admin1": _optional_text(item.get("admin1")),
                "admin2": _optional_text(item.get("admin2")),
                "country": _optional_text(item.get("country")) or "India",
                "country_code": country_code,
                "latitude": latitude,
                "longitude": longitude,
                "timezone": _optional_text(item.get("timezone")),
                "source": "Open-Meteo Geocoding API / GeoNames",
            })
        return items

    def get_weather(self, latitude: float, longitude: float) -> dict[str, Any]:
        params = {
            "latitude": latitude,
            "longitude": longitude,
            "current": "temperature_2m,relative_humidity_2m,precipitation,wind_speed_10m,weather_code,visibility",
            "hourly": "temperature_2m,relative_humidity_2m,precipitation,precipitation_probability,wind_speed_10m,weather_code,visibility",
            "forecast_days": 1,
            "timezone": "auto",
        }
        payload = self._get_json(f"{FORECAST_URL}?{urlencode(params)}", "forecast")
        return _normalize_forecast(payload, latitude, longitude)

    def _get_json(self, url: str, operation: str) -> dict[str, Any]:
        request = Request(url, headers={"Accept": "application/json", "User-Agent": "FrostlineAI/0.4 (non-commercial public-interest project)"})
        started = time.monotonic()
        try:
            with urlopen(request, timeout=self.timeout_seconds) as response:
                raw = response.read(512_001)
                if len(raw) > 512_000:
                    raise WeatherProviderError("Provider response exceeds the configured size limit.")
                payload = json.loads(raw.decode("utf-8"))
        except (TimeoutError, socket.timeout):
            _log_provider_event(operation, "timeout", started)
            raise WeatherProviderError("Weather provider request timed out.") from None
        except HTTPError as error:
            _log_provider_event(operation, "http_error", started, status=error.code)
            raise WeatherProviderError("Weather provider returned an HTTP error.") from None
        except (URLError, OSError):
            _log_provider_event(operation, "unavailable", started)
            raise WeatherProviderError("Weather provider is unavailable.") from None
        except (UnicodeDecodeError, json.JSONDecodeError):
            _log_provider_event(operation, "malformed_response", started)
            raise WeatherProviderError("Weather provider returned malformed JSON.") from None
        if not isinstance(payload, dict) or payload.get("error") is True:
            _log_provider_event(operation, "malformed_response", started)
            raise WeatherProviderError("Weather provider returned an invalid response.")
        _log_provider_event(operation, "success", started)
        return payload


def _normalize_forecast(payload: dict[str, Any], requested_lat: float, requested_lon: float, now: datetime | None = None) -> dict[str, Any]:
    current = payload.get("current")
    if not isinstance(current, dict) or not isinstance(current.get("time"), str):
        raise WeatherProviderError("Weather provider omitted current forecast time or data.")
    timezone_name = _optional_text(payload.get("timezone"))
    try:
        current_time = _provider_datetime(current["time"], timezone_name)
    except (ValueError, ZoneInfoNotFoundError):
        raise WeatherProviderError("Weather provider returned an invalid forecast timestamp or timezone.") from None
    current_units = payload.get("current_units") if isinstance(payload.get("current_units"), dict) else {}
    current_values = {
        "temperature": _finite_number(current.get("temperature_2m")),
        "relative_humidity": _finite_number(current.get("relative_humidity_2m")),
        "wind_speed": _finite_number(current.get("wind_speed_10m")),
        "precipitation": _finite_number(current.get("precipitation")),
        "visibility": _finite_number(current.get("visibility")),
        "weather_code": _integer(current.get("weather_code")),
    }
    field_map = {
        "temperature": ("temperature_2m", "temperature_c", "°C"),
        "relative_humidity": ("relative_humidity_2m", "relative_humidity_pct", "%"),
        "wind_speed": ("wind_speed_10m", "wind_speed_kmh", "km/h"),
        "precipitation": ("precipitation", "precipitation_mm", "mm"),
        "visibility": ("visibility", "visibility_m", "m"),
        "weather_code": ("weather_code", "weather_code", "WMO code"),
    }
    unavailable_fields = [
        field_map[key][1] for key, value in current_values.items() if value is None
    ]
    current_result = {
        "time": current_time.isoformat(),
        "classification": "model_forecast",
        "classification_note": "Open-Meteo model-based current forecast; not a direct observation.",
    }
    for key, value in current_values.items():
        provider_key, output_key, default_unit = field_map[key]
        current_result[output_key] = value
        current_result[f"{output_key}_unit"] = current_units.get(provider_key, default_unit)

    hourly = payload.get("hourly") if isinstance(payload.get("hourly"), dict) else {}
    hourly_times = hourly.get("time", [])
    hourly_units = payload.get("hourly_units") if isinstance(payload.get("hourly_units"), dict) else {}
    forecasts: list[dict[str, Any]] = []
    if isinstance(hourly_times, list):
        for index, forecast_time in enumerate(hourly_times[:7]):
            if not isinstance(forecast_time, str):
                continue
            try:
                normalized_time = _provider_datetime(forecast_time, timezone_name).isoformat()
            except (ValueError, ZoneInfoNotFoundError):
                continue
            entry: dict[str, Any] = {"time": normalized_time, "classification": "model_forecast"}
            for key, (provider_key, output_key, default_unit) in field_map.items():
                values = hourly.get(provider_key)
                value = _finite_number(values[index]) if isinstance(values, list) and index < len(values) else None
                entry[output_key] = value
                entry[f"{output_key}_unit"] = hourly_units.get(provider_key, default_unit)
            forecasts.append(entry)

    now_utc = (now or datetime.now(timezone.utc)).astimezone(timezone.utc)
    age_minutes = max(0.0, (now_utc - current_time.astimezone(timezone.utc)).total_seconds() / 60)
    try:
        stale_after = max(1, int(os.getenv("WEATHER_STALE_AFTER_MINUTES", "120")))
    except ValueError:
        stale_after = 120
    freshness_status = "unknown" if age_minutes is None else "stale" if age_minutes > stale_after else "fresh"

    return {
        "status": "available",
        "provider": "Open-Meteo",
        "source": "Open-Meteo Forecast API",
        "attribution": ATTRIBUTION,
        "attribution_url": ATTRIBUTION_URL,
        "provider_terms_url": PROVIDER_TERMS_URL,
        "model_grid_coordinates": {
            "latitude": _finite_number(payload.get("latitude")) if _finite_number(payload.get("latitude")) is not None else requested_lat,
            "longitude": _finite_number(payload.get("longitude")) if _finite_number(payload.get("longitude")) is not None else requested_lon,
        },
        "timezone": timezone_name,
        "current": current_result,
        "forecasts": forecasts,
        "retrieved_at": now_utc.isoformat(),
        "freshness": {"status": freshness_status, "age_minutes": round(age_minutes, 1) if age_minutes is not None else None, "stale_after_minutes": stale_after},
        "unavailable_fields": unavailable_fields,
        "data_classification": "model_forecast",
    }


def _finite_number(value: Any) -> float | None:
    if isinstance(value, bool) or not isinstance(value, (int, float)) or not math.isfinite(value):
        return None
    return float(value)


def _provider_datetime(value: str, timezone_name: str | None) -> datetime:
    parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
    if parsed.tzinfo is not None:
        return parsed
    if timezone_name:
        return parsed.replace(tzinfo=ZoneInfo(timezone_name))
    return parsed.replace(tzinfo=timezone.utc)


def _integer(value: Any) -> int | None:
    number = _finite_number(value)
    return int(number) if number is not None and number.is_integer() else None


def _optional_text(value: Any) -> str | None:
    return value.strip() if isinstance(value, str) and value.strip() else None


def _log_provider_event(operation: str, outcome: str, started: float, status: int | None = None) -> None:
    logger.info(json.dumps({
        "event": "weather_provider_request",
        "provider": "open_meteo",
        "operation": operation,
        "outcome": outcome,
        "status_code": status,
        "duration_ms": round((time.monotonic() - started) * 1000, 1),
    }, separators=(",", ":")))


class CachedWeatherProvider:
    """Small bounded TTL cache; keys are coarse coordinates and never logged."""

    def __init__(self, provider: WeatherProvider, max_entries: int = 256, ttl_seconds: int | None = None, clock=time.monotonic) -> None:
        self.provider = provider
        self.max_entries = max(1, max_entries)
        if ttl_seconds is None:
            try:
                ttl_seconds = int(os.getenv("WEATHER_CACHE_TTL_SECONDS", "300"))
            except ValueError:
                ttl_seconds = 300
        self.ttl_seconds = max(0, ttl_seconds)
        self.clock = clock
        self._weather: OrderedDict[tuple[float, float], tuple[float, dict[str, Any]]] = OrderedDict()

    def search_locations(self, query: str) -> list[dict[str, Any]]:
        return self.provider.search_locations(query)

    def get_weather(self, latitude: float, longitude: float) -> dict[str, Any]:
        key = (round(latitude, 2), round(longitude, 2))
        now = self.clock()
        cached = self._weather.get(key)
        if cached and now - cached[0] <= self.ttl_seconds:
            self._weather.move_to_end(key)
            logger.info(json.dumps({"event": "weather_cache", "outcome": "hit"}, separators=(",", ":")))
            return deepcopy(cached[1])
        if cached:
            del self._weather[key]
        result = self.provider.get_weather(latitude, longitude)
        if self.ttl_seconds:
            self._weather[key] = (now, deepcopy(result))
            self._weather.move_to_end(key)
            while len(self._weather) > self.max_entries:
                self._weather.popitem(last=False)
        logger.info(json.dumps({"event": "weather_cache", "outcome": "miss"}, separators=(",", ":")))
        return result


_provider: CachedWeatherProvider | None = None


def get_weather_provider() -> CachedWeatherProvider:
    global _provider
    if _provider is None:
        _provider = CachedWeatherProvider(OpenMeteoProvider())
    return _provider


def reset_weather_provider() -> None:
    """Reset singleton for isolated tests or explicit runtime reconfiguration."""
    global _provider
    _provider = None


def get_weather(latitude: float, longitude: float, provider: WeatherProvider | None = None) -> dict[str, Any]:
    try:
        return (provider or get_weather_provider()).get_weather(latitude, longitude)
    except WeatherProviderError:
        logger.warning(json.dumps({"event": "weather_request_failed", "provider": "open_meteo"}, separators=(",", ":")))
        raise ApiError(503, "weather_unavailable", "Weather information is temporarily unavailable. Try again later.") from None


def search_locations(query: str, provider: WeatherProvider | None = None) -> dict[str, Any]:
    try:
        items = (provider or get_weather_provider()).search_locations(query)
    except WeatherProviderError:
        logger.warning(json.dumps({"event": "location_search_failed", "provider": "open_meteo"}, separators=(",", ":")))
        raise ApiError(503, "location_search_unavailable", "Location search is temporarily unavailable. Try again later.") from None
    return {"items": items, "source": "Open-Meteo Geocoding API / GeoNames", "attribution": GEOCODING_ATTRIBUTION, "attribution_url": GEOCODING_ATTRIBUTION_URL, "license": "CC BY 4.0", "license_url": GEOCODING_LICENSE_URL}


def _normalize_forecast_for_test(payload: dict[str, Any], latitude: float, longitude: float, now: datetime) -> dict[str, Any]:
    """Exposed internal wrapper to keep normalization directly unit-testable."""
    return _normalize_forecast(payload, latitude, longitude, now)
