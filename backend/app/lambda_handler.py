"""AWS Lambda entry point configured by template.yaml."""

import os
from typing import Any

from app.handlers.api import handle_event
from app.services.journey_store import DynamoDbJourneyStore, JourneyStore


def _store() -> JourneyStore | None:
    table_name = os.environ.get("JOURNEYS_TABLE", "").strip()
    if not table_name:
        # Journey handlers resolve explicit dev memory mode or return a safe 503.
        return None
    return DynamoDbJourneyStore(table_name, os.environ.get("AWS_REGION"), os.environ.get("DYNAMODB_ENDPOINT_URL") or None)


def lambda_handler(event: dict[str, Any], context: Any) -> dict[str, Any]:
    method = event.get("httpMethod") or event.get("requestContext", {}).get("http", {}).get("method") or ""
    path = event.get("path") or event.get("rawPath") or ""

    if str(method).upper() == "GET" and str(path).rstrip("/") == "/health":
        return handle_event(event, None)

    return handle_event(event, _store())
