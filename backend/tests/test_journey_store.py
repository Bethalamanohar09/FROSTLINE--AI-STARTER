"""Mocked DynamoDB adapter tests; no AWS services or credentials are used."""

from types import SimpleNamespace

import boto3
import pytest
from botocore.exceptions import ClientError

from app.models.errors import ApiError
from app.services.journey_store import DynamoDbJourneyStore, decode_cursor


class FakeTable:
    def __init__(self):
        self.items = {}
        self.fail_next = False

    def _fail_if_requested(self):
        if self.fail_next:
            self.fail_next = False
            raise ClientError({"Error": {"Code": "InternalServerError", "Message": "mock failure"}}, "Query")

    def put_item(self, Item, ConditionExpression):
        self._fail_if_requested()
        key = (Item["owner_id"], Item["journey_id"])
        if key in self.items:
            raise ClientError({"Error": {"Code": "ConditionalCheckFailedException", "Message": "exists"}}, "PutItem")
        self.items[key] = dict(Item)

    def query(self, **kwargs):
        self._fail_if_requested()
        owner_id = kwargs["ExpressionAttributeValues"][":owner_id"]
        items = sorted((item for (owner, _), item in self.items.items() if owner == owner_id), key=lambda item: item["journey_id"])
        start_key = kwargs.get("ExclusiveStartKey")
        if start_key:
            index = next(i for i, item in enumerate(items) if item["journey_id"] == start_key["journey_id"])
            items = items[index + 1:]
        limit = kwargs["Limit"]
        page = items[:limit]
        last_key = {"owner_id": owner_id, "journey_id": page[-1]["journey_id"]} if len(items) > limit and page else None
        return {"Items": page, **({"LastEvaluatedKey": last_key} if last_key else {})}

    def get_item(self, Key, ConsistentRead):
        self._fail_if_requested()
        item = self.items.get((Key["owner_id"], Key["journey_id"]))
        return {"Item": dict(item)} if item else {}

    def update_item(self, Key, **kwargs):
        self._fail_if_requested()
        item = self.items.get((Key["owner_id"], Key["journey_id"]))
        if not item or item["status"] != "planned":
            raise ClientError({"Error": {"Code": "ConditionalCheckFailedException", "Message": "condition"}}, "UpdateItem")
        values = kwargs["ExpressionAttributeValues"]
        item["status"] = values[":status"]
        item["updated_at"] = values[":updated_at"]
        return {"Attributes": dict(item)}


@pytest.fixture
def table(monkeypatch):
    resource = FakeTable()
    monkeypatch.setattr(boto3, "resource", lambda *_args, **_kwargs: SimpleNamespace(Table=lambda _name: resource))
    return resource


def journey(owner, journey_id, created_at):
    return {"journey_id": journey_id, "owner_id": owner, "origin": "A", "destination": "B", "departure_at": created_at, "transport_type": "walk", "notes": "", "status": "planned", "created_at": created_at}


def test_dynamodb_store_persists_and_lists_only_owner_records_with_cursor(table):
    store = DynamoDbJourneyStore("journeys", "ap-south-2")
    store.create(journey("owner-a", "journey-1", "2026-12-19T10:00:00+00:00"))
    store.create(journey("owner-a", "journey-2", "2026-12-20T10:00:00+00:00"))
    store.create(journey("owner-b", "journey-3", "2026-12-20T11:00:00+00:00"))

    first, cursor = store.list_for_owner("owner-a", limit=1)
    assert len(first) == 1
    assert cursor
    second, next_cursor = store.list_for_owner("owner-a", limit=1, cursor=cursor)
    assert len(second) == 1
    assert next_cursor is None
    assert first[0]["owner_id"] == second[0]["owner_id"] == "owner-a"
    assert store.get_for_owner("owner-b", first[0]["journey_id"]) is None
    assert store.get_for_owner(first[0]["owner_id"], first[0]["journey_id"])["journey_id"] == first[0]["journey_id"]


def test_dynamodb_store_updates_only_planned_owner_record(table):
    store = DynamoDbJourneyStore("journeys")
    record = journey("owner-a", "journey-1", "2026-12-20T10:00:00+00:00")
    store.create(record)
    updated = store.update_status("owner-a", "journey-1", "completed", "2026-12-20T11:00:00+00:00")
    assert updated["status"] == "completed"
    assert updated["updated_at"] == "2026-12-20T11:00:00+00:00"
    assert store.update_status("owner-b", "journey-1", "cancelled", "now") is None
    assert store.update_status("owner-a", "journey-1", "cancelled", "now") is None


@pytest.mark.parametrize("operation", ["list", "get"])
def test_dynamodb_client_failure_is_normalized(operation, table):
    store = DynamoDbJourneyStore("journeys")
    table.fail_next = True
    with pytest.raises(ApiError) as error:
        store.list_for_owner("owner-a") if operation == "list" else store.get_for_owner("owner-a", "journey-1")
    assert error.value.status_code == 503
    assert error.value.code == "journey_storage_unavailable"


def test_cursor_cannot_be_reused_for_another_owner():
    from app.services.journey_store import encode_cursor

    cursor = encode_cursor({"owner_id": "owner-a", "journey_id": "journey-1"})
    with pytest.raises(ApiError) as error:
        decode_cursor(cursor, "owner-b")
    assert error.value.status_code == 400
