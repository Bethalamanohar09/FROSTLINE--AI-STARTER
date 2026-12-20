"""Consistent response envelope for API Gateway and local HTTP."""

import json
import os
from typing import Any


def response(status_code: int, data: dict[str, Any]) -> dict[str, Any]:
    return {
        "statusCode": status_code,
        "headers": {
            "Content-Type": "application/json; charset=utf-8",
            "Access-Control-Allow-Origin": os.environ.get("CORS_ALLOWED_ORIGIN", "http://localhost:5173"),
            "Access-Control-Allow-Headers": "Content-Type,Authorization",
            "Access-Control-Allow-Methods": "GET,POST,PATCH,OPTIONS",
        },
        "body": "" if status_code == 204 else json.dumps(data, ensure_ascii=False),
    }
