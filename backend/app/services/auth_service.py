"""Cognito access-token verification and explicit local development identity."""

import os
import re
from typing import Any

import jwt
from jwt import InvalidTokenError, PyJWKClient, PyJWKClientConnectionError, PyJWKClientError

from app.models.auth import Principal
from app.models.errors import ApiError

_jwks_clients: dict[str, PyJWKClient] = {}
_LOCAL_SUBJECT = re.compile(r"^[A-Za-z0-9_-]{1,80}$")


def _client_for_issuer(issuer: str) -> PyJWKClient:
    client = _jwks_clients.get(issuer)
    if client is None:
        client = PyJWKClient(f"{issuer}/.well-known/jwks.json", cache_keys=True, lifespan=3600)
        _jwks_clients[issuer] = client
    return client


def authenticate_request(event: dict[str, Any]) -> Principal:
    headers = event.get("headers") or {}
    authorization = next((value for name, value in headers.items() if str(name).lower() == "authorization"), "")
    scheme, _, token = str(authorization).partition(" ")
    if scheme.lower() != "bearer" or not token:
        raise ApiError(401, "unauthorized", "A valid sign-in token is required for this action.")

    mode = os.environ.get("AUTH_MODE", "cognito").strip().lower()
    if mode == "development":
        if not token.startswith("local-dev:"):
            raise ApiError(401, "unauthorized", "This local API accepts only its labelled development identity.")
        subject = token.removeprefix("local-dev:")
        if not _LOCAL_SUBJECT.fullmatch(subject):
            raise ApiError(401, "unauthorized", "The local development identity is malformed.")
        return Principal(subject=f"local:{subject}", authentication_mode="development")
    if mode != "cognito":
        raise ApiError(503, "auth_unavailable", "Backend authentication is not configured.")

    pool_id = os.environ.get("COGNITO_USER_POOL_ID", "").strip()
    app_client_id = os.environ.get("COGNITO_APP_CLIENT_ID", "").strip()
    if not pool_id or not app_client_id or "_" not in pool_id:
        raise ApiError(503, "auth_unavailable", "Cognito verification is not configured on this API.")
    region = pool_id.split("_", 1)[0]
    issuer = f"https://cognito-idp.{region}.amazonaws.com/{pool_id}"

    try:
        signing_key = _client_for_issuer(issuer).get_signing_key_from_jwt(token)
        claims = jwt.decode(
            token,
            signing_key.key,
            algorithms=["RS256"],
            issuer=issuer,
            options={"verify_aud": False, "require": ["exp", "iat", "iss", "sub", "token_use", "client_id"]},
        )
    except PyJWKClientConnectionError:
        raise ApiError(503, "auth_unavailable", "Cognito signing keys could not be reached. Try again shortly.") from None
    except (InvalidTokenError, PyJWKClientError, ValueError):
        raise ApiError(401, "unauthorized", "The supplied sign-in token is invalid or expired.") from None

    if claims.get("token_use") != "access" or claims.get("client_id") != app_client_id:
        raise ApiError(401, "unauthorized", "The supplied token is not an access token for this application.")
    subject = claims.get("sub")
    if not isinstance(subject, str) or not subject:
        raise ApiError(401, "unauthorized", "The supplied token has no valid user identity.")
    raw_groups = claims.get("cognito:groups", [])
    groups = tuple(group for group in raw_groups if isinstance(group, str)) if isinstance(raw_groups, list) else ()
    return Principal(subject=subject, groups=groups)
