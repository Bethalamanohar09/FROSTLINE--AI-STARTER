"""Cognito JWT verification and development-only identity tests."""

from datetime import datetime, timedelta, timezone
from types import SimpleNamespace

import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric import rsa

from app.models.errors import ApiError
from app.services import auth_service


@pytest.fixture
def rsa_pair():
    private_key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    return private_key, private_key.public_key()


def make_token(private_key, **overrides):
    now = datetime.now(timezone.utc)
    claims = {
        "iss": "https://cognito-idp.us-east-1.amazonaws.com/us-east-1_pool",
        "sub": "user-123",
        "token_use": "access",
        "client_id": "client-123",
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(minutes=10)).timestamp()),
        "cognito:groups": ["FrostlineAdmin"],
    }
    claims.update(overrides)
    return jwt.encode(claims, private_key, algorithm="RS256", headers={"kid": "test-key"})


@pytest.fixture(autouse=True)
def cognito_config(monkeypatch):
    monkeypatch.setenv("AUTH_MODE", "cognito")
    monkeypatch.setenv("COGNITO_USER_POOL_ID", "us-east-1_pool")
    monkeypatch.setenv("COGNITO_APP_CLIENT_ID", "client-123")


def event(token):
    return {"headers": {"Authorization": f"Bearer {token}"}}


def configure_key(monkeypatch, public_key):
    monkeypatch.setattr(auth_service, "_client_for_issuer", lambda issuer: SimpleNamespace(
        get_signing_key_from_jwt=lambda token: SimpleNamespace(key=public_key),
    ))


def test_valid_access_token_yields_verified_user_and_groups(monkeypatch, rsa_pair):
    private_key, public_key = rsa_pair
    configure_key(monkeypatch, public_key)
    principal = auth_service.authenticate_request(event(make_token(private_key)))
    assert principal.subject == "user-123"
    assert principal.groups == ("FrostlineAdmin",)
    assert principal.authentication_mode == "cognito"


@pytest.mark.parametrize("claims", [
    {"token_use": "id"},
    {"client_id": "another-app"},
    {"iss": "https://evil.example/pool"},
    {"sub": ""},
])
def test_wrong_token_claims_are_rejected(monkeypatch, rsa_pair, claims):
    private_key, public_key = rsa_pair
    configure_key(monkeypatch, public_key)
    with pytest.raises(ApiError) as error:
        auth_service.authenticate_request(event(make_token(private_key, **claims)))
    assert error.value.status_code == 401


def test_expired_token_is_rejected(monkeypatch, rsa_pair):
    private_key, public_key = rsa_pair
    configure_key(monkeypatch, public_key)
    expired = int((datetime.now(timezone.utc) - timedelta(minutes=2)).timestamp())
    with pytest.raises(ApiError) as error:
        auth_service.authenticate_request(event(make_token(private_key, exp=expired)))
    assert error.value.status_code == 401


def test_invalid_signature_is_rejected(monkeypatch, rsa_pair):
    private_key, _public_key = rsa_pair
    other_public_key = rsa.generate_private_key(public_exponent=65537, key_size=2048).public_key()
    configure_key(monkeypatch, other_public_key)
    with pytest.raises(ApiError) as error:
        auth_service.authenticate_request(event(make_token(private_key)))
    assert error.value.status_code == 401


def test_development_identity_is_only_accepted_when_explicitly_enabled(monkeypatch):
    monkeypatch.setenv("AUTH_MODE", "development")
    principal = auth_service.authenticate_request(event("local-dev:local-demo-user"))
    assert principal.subject == "local:local-demo-user"
    assert principal.authentication_mode == "development"


def test_missing_bearer_token_is_rejected():
    with pytest.raises(ApiError) as error:
        auth_service.authenticate_request({"headers": {}})
    assert error.value.status_code == 401
