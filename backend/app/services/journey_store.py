"""Owner-scoped journey repositories for local development and DynamoDB."""

from __future__ import annotations

import base64
import json
import logging
import os
from typing import Any, Protocol

from botocore.exceptions import BotoCoreError, ClientError

from app.models.errors import ApiError

logger = logging.getLogger(__name__)


class JourneyStore(Protocol):
    def create(self, journey: dict[str, Any]) -> None: ...

    def list_for_owner(self, owner_id: str, limit: int = 100, cursor: str | None = None) -> tuple[list[dict[str, Any]], str | None]: ...

    def get_for_owner(self, owner_id: str, journey_id: str) -> dict[str, Any] | None: ...

    def update_status(self, owner_id: str, journey_id: str, status: str, updated_at: str) -> dict[str, Any] | None: ...


class InMemoryJourneyStore:
    """Volatile local adapter. A new server process starts with an empty store."""

    def __init__(self) -> None:
        self.items: dict[tuple[str, str], dict[str, Any]] = {}

    def create(self, journey: dict[str, Any]) -> None:
        key = (journey["owner_id"], journey["journey_id"])
        if key in self.items:
            raise ApiError(409, "journey_conflict", "The journey could not be saved because its ID already exists.")
        self.items[key] = dict(journey)

    def list_for_owner(self, owner_id: str, limit: int = 100, cursor: str | None = None) -> tuple[list[dict[str, Any]], str | None]:
        items = [dict(item) for (owner, _), item in self.items.items() if owner == owner_id]
        items = sorted(items, key=lambda item: item["created_at"], reverse=True)
        if cursor:
            cursor_key = decode_cursor(cursor, owner_id)
            cursor_index = next((i for i, item in enumerate(items) if item["journey_id"] == cursor_key["journey_id"]), None)
            if cursor_index is None:
                raise ApiError(400, "invalid_cursor", "The journey page cursor no longer points to a journey.")
            items = items[cursor_index + 1:]
        page = items[:limit]
        next_cursor = encode_cursor({"owner_id": owner_id, "journey_id": page[-1]["journey_id"]}) if len(items) > limit and page else None
        return page, next_cursor

    def get_for_owner(self, owner_id: str, journey_id: str) -> dict[str, Any] | None:
        item = self.items.get((owner_id, journey_id))
        return dict(item) if item else None

    def update_status(self, owner_id: str, journey_id: str, status: str, updated_at: str) -> dict[str, Any] | None:
        item = self.items.get((owner_id, journey_id))
        if not item or item["status"] != "planned":
            return None
        item["status"] = status
        item["updated_at"] = updated_at
        return dict(item)


class DynamoDbJourneyStore:
    """DynamoDB adapter using (owner_id, journey_id) as its composite key."""

    def __init__(self, table_name: str, region: str | None = None, endpoint_url: str | None = None) -> None:
        import boto3

        self.table = boto3.resource("dynamodb", region_name=region, endpoint_url=endpoint_url).Table(table_name)

    def create(self, journey: dict[str, Any]) -> None:
        try:
            self.table.put_item(
                Item=journey,
                ConditionExpression="attribute_not_exists(owner_id) AND attribute_not_exists(journey_id)",
            )
        except ClientError as error:
            if _error_code(error) == "ConditionalCheckFailedException":
                raise ApiError(409, "journey_conflict", "The journey could not be saved because its ID already exists.") from None
            _raise_storage_error(error)
        except BotoCoreError:
            _raise_storage_error()

    def list_for_owner(self, owner_id: str, limit: int = 100, cursor: str | None = None) -> tuple[list[dict[str, Any]], str | None]:
        try:
            query: dict[str, Any] = dict(
                KeyConditionExpression="#owner_id = :owner_id",
                ExpressionAttributeNames={"#owner_id": "owner_id"},
                ExpressionAttributeValues={":owner_id": owner_id},
                Limit=max(1, min(limit, 100)),
            )
            if cursor:
                query["ExclusiveStartKey"] = decode_cursor(cursor, owner_id)
            result = self.table.query(**query)
            items = result.get("Items", [])
            next_key = result.get("LastEvaluatedKey")
            next_cursor = encode_cursor(next_key) if next_key else None
            return sorted(items, key=lambda item: item.get("created_at", ""), reverse=True), next_cursor
        except (ClientError, BotoCoreError):
            _raise_storage_error()

    def get_for_owner(self, owner_id: str, journey_id: str) -> dict[str, Any] | None:
        try:
            result = self.table.get_item(
                Key={"owner_id": owner_id, "journey_id": journey_id},
                ConsistentRead=True,
            )
            return result.get("Item")
        except (ClientError, BotoCoreError):
            _raise_storage_error()

    def update_status(self, owner_id: str, journey_id: str, status: str, updated_at: str) -> dict[str, Any] | None:
        try:
            result = self.table.update_item(
                Key={"owner_id": owner_id, "journey_id": journey_id},
                UpdateExpression="SET #status = :status, updated_at = :updated_at",
                ConditionExpression="attribute_exists(owner_id) AND #status = :planned",
                ExpressionAttributeNames={"#status": "status"},
                ExpressionAttributeValues={":status": status, ":updated_at": updated_at, ":planned": "planned"},
                ReturnValues="ALL_NEW",
            )
            return result.get("Attributes")
        except ClientError as error:
            if _error_code(error) == "ConditionalCheckFailedException":
                return None
            _raise_storage_error(error)
        except BotoCoreError:
            _raise_storage_error()


def configured_journey_store() -> JourneyStore:
    """Resolve durable storage; permit memory only by explicit local opt-in."""
    table_name = os.getenv("JOURNEYS_TABLE", "").strip()
    if table_name:
        return DynamoDbJourneyStore(
            table_name,
            os.getenv("AWS_REGION"),
            os.getenv("DYNAMODB_ENDPOINT_URL") or None,
        )
    if os.getenv("AUTH_MODE", "cognito").strip().lower() == "development" and os.getenv("JOURNEYS_STORE", "").strip().lower() == "memory":
        global _local_store
        if _local_store is None:
            _local_store = InMemoryJourneyStore()
        return _local_store
    raise ApiError(503, "journey_storage_unavailable", "Journey storage is not configured for this environment.")


_local_store: InMemoryJourneyStore | None = None


def _error_code(error: ClientError) -> str:
    return str(error.response.get("Error", {}).get("Code", ""))


def _raise_storage_error(error: Exception | None = None) -> None:
    logger.error("Journey persistence operation failed", extra={"error_type": type(error).__name__ if error else "BotoCoreError"})
    raise ApiError(503, "journey_storage_unavailable", "Journey storage is temporarily unavailable. Try again later.") from None


def encode_cursor(key: dict[str, Any]) -> str:
    raw = json.dumps(key, separators=(",", ":")).encode("utf-8")
    return base64.urlsafe_b64encode(raw).decode("ascii").rstrip("=")


def decode_cursor(cursor: str, owner_id: str) -> dict[str, Any]:
    try:
        raw = base64.urlsafe_b64decode(cursor + "=" * (-len(cursor) % 4))
        key = json.loads(raw.decode("utf-8"))
    except (ValueError, UnicodeDecodeError, json.JSONDecodeError):
        raise ApiError(400, "invalid_cursor", "The journey page cursor is invalid.") from None
    if not isinstance(key, dict) or key.get("owner_id") != owner_id or not isinstance(key.get("journey_id"), str):
        raise ApiError(400, "invalid_cursor", "The journey page cursor is invalid for this account.")
    return {"owner_id": owner_id, "journey_id": key["journey_id"]}
