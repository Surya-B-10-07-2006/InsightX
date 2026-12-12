import asyncio
import sys
from pathlib import Path

import pytest
from cryptography.fernet import Fernet
from fastapi import HTTPException

BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from config import settings
from database import LocalCollection
from routers import auth as auth_router
from security import decrypt_secret, encrypt_secret


def test_settings_store_encrypted_tokens_and_return_only_status(
    monkeypatch, tmp_path
):
    key = Fernet.generate_key().decode("ascii")
    monkeypatch.setattr(settings, "ENCRYPTION_KEY", key)
    users = LocalCollection("users", str(tmp_path))
    asyncio.run(
        users.insert_one(
            {
                "id": "secret-user",
                "name": "Test User",
                "email": "test@example.com",
            }
        )
    )
    monkeypatch.setattr(
        auth_router.db_manager,
        "get_collection",
        lambda _name: users,
    )
    groq_key = "private-groq-token"
    github_token = "private-github-token"

    response = asyncio.run(
        auth_router.update_settings(
            auth_router.SettingsUpdateRequest(
                groq_api_key=groq_key,
                github_token=github_token,
            ),
            "secret-user",
        )
    )

    stored = asyncio.run(users.find_one({"id": "secret-user"}))
    assert stored["groq_api_key_encrypted"] != groq_key
    assert stored["github_token_encrypted"] != github_token
    assert stored["groq_api_key"] is None
    assert stored["github_token"] is None
    assert decrypt_secret(stored["groq_api_key_encrypted"]) == groq_key
    assert decrypt_secret(stored["github_token_encrypted"]) == github_token
    assert response["user"]["groq_api_key_is_set"] is True
    assert response["user"]["github_token_is_set"] is True
    assert groq_key not in repr(response)
    assert github_token not in repr(response)


def test_secret_storage_requires_a_fernet_key(monkeypatch, tmp_path):
    monkeypatch.setattr(settings, "ENCRYPTION_KEY", "")
    users = LocalCollection("users", str(tmp_path))
    asyncio.run(
        users.insert_one(
            {
                "id": "secret-user",
                "name": "Test User",
                "email": "test@example.com",
            }
        )
    )
    monkeypatch.setattr(
        auth_router.db_manager,
        "get_collection",
        lambda _name: users,
    )

    with pytest.raises(HTTPException) as error:
        asyncio.run(
            auth_router.update_settings(
                auth_router.SettingsUpdateRequest(github_token="private-token"),
                "secret-user",
            )
        )

    assert error.value.status_code == 503
    assert "ENCRYPTION_KEY is required" in error.value.detail


def test_encrypt_decrypt_round_trip():
    key = Fernet.generate_key().decode("ascii")
    previous_key = settings.ENCRYPTION_KEY
    settings.ENCRYPTION_KEY = key
    try:
        encrypted = encrypt_secret("round-trip-secret")
        assert encrypted is not None
        assert encrypted != "round-trip-secret"
        assert decrypt_secret(encrypted) == "round-trip-secret"
    finally:
        settings.ENCRYPTION_KEY = previous_key
