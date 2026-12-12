import asyncio
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

from fastapi.routing import APIRoute
from fastapi.testclient import TestClient

BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from database import LocalCollection
from config import Settings
from main import app
from routers import auth as auth_router


class _EmptySessions:
    async def find_one(self, _query):
        return None


def test_cookie_defaults_secure_and_cors_is_explicit(monkeypatch):
    monkeypatch.delenv("COOKIE_SECURE", raising=False)
    assert Settings(_env_file=None).COOKIE_SECURE is True

    cors = next(
        middleware
        for middleware in app.user_middleware
        if middleware.cls.__name__ == "CORSMiddleware"
    )
    assert "*" not in cors.kwargs["allow_methods"]
    assert "*" not in cors.kwargs["allow_headers"]
    assert cors.kwargs["allow_origins"]


def test_all_non_public_api_routes_require_a_session(monkeypatch):
    monkeypatch.setattr(
        auth_router.db_manager,
        "get_collection",
        lambda _name: _EmptySessions(),
    )
    public_paths = {
        "/api/auth/signup",
        "/api/auth/login",
        "/api/auth/boot",
        "/api/auth/logout",
    }
    request_bodies = {
        "/api/github/analyze": {"repo_url": "https://github.com/example/repo"},
        "/api/collaboration/comment": {
            "project_id": "route-auth-test",
            "content": "test",
        },
        "/api/collaboration/approve": {
            "project_id": "route-auth-test",
            "decision": "APPROVED",
        },
    }

    client = TestClient(app)
    checked_routes = 0
    for route in app.routes:
        if not isinstance(route, APIRoute) or not route.path.startswith("/api/"):
            continue
        if route.path in public_paths:
            continue
        for method in route.methods - {"HEAD", "OPTIONS"}:
            path = route.path.replace("{project_id}", "route-auth-test")
            body = request_bodies.get(route.path)
            response = client.request(
                method,
                path,
                json=body if body is not None else ({} if method in {"POST", "PUT", "PATCH"} else None),
            )
            assert response.status_code == 401, (method, route.path, response.text)
            checked_routes += 1

    assert checked_routes > 0


def _session_document(session_token, csrf_token):
    now = datetime.now(timezone.utc)
    return {
        "id": "csrf-session",
        "token_hash": auth_router._token_hash(session_token),
        "user_id": "csrf-user",
        "csrf_token": csrf_token,
        "created_at": now.isoformat(),
        "last_activity": now.isoformat(),
        "expires_at": (now + timedelta(hours=1)).isoformat(),
    }


def _session_collection(tmp_path, session_token, csrf_token):
    sessions = LocalCollection("sessions", str(tmp_path))
    asyncio.run(sessions.insert_one(_session_document(session_token, csrf_token)))
    return sessions


def test_boot_and_logout_reject_missing_csrf_for_existing_session(
    monkeypatch, tmp_path
):
    session_token = "test-session-token"
    csrf_token = "test-csrf-token"
    sessions = _session_collection(tmp_path, session_token, csrf_token)
    monkeypatch.setattr(
        auth_router.db_manager,
        "get_collection",
        lambda _name: sessions,
    )

    for path in ("/api/auth/boot", "/api/auth/logout"):
        client = TestClient(app)
        client.cookies.set(auth_router.SESSION_COOKIE, session_token)

        rejected = client.post(path)
        assert rejected.status_code == 403
        assert rejected.json()["detail"] == "CSRF validation failed"

        accepted = client.post(path, headers={auth_router.CSRF_HEADER: csrf_token})
        assert accepted.status_code == 200
        asyncio.run(sessions.delete_one({"token_hash": auth_router._token_hash(session_token)}))
        asyncio.run(sessions.insert_one(_session_document(session_token, csrf_token)))
