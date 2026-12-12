import asyncio
import sys
from pathlib import Path

import pytest

BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from config import settings
from services import github_service


class _Response:
    def __init__(self, status_code, data=None, headers=None, text=""):
        self.status_code = status_code
        self._data = data or {}
        self.headers = headers or {}
        self.text = text

    def json(self):
        return self._data


class _GitHubClient:
    calls = []

    def __init__(self, **_kwargs):
        pass

    async def __aenter__(self):
        return self

    async def __aexit__(self, *_args):
        return None

    async def get(self, url, headers, params=None):
        self.calls.append((url, headers))
        if url.endswith("/repos/owner/repo"):
            if headers.get("Authorization"):
                return _Response(401)
            return _Response(
                200,
                {
                    "default_branch": "main",
                    "full_name": "owner/repo",
                    "private": False,
                    "size": 1,
                },
            )
        if "/git/trees/" in url:
            return _Response(200, {"tree": []})
        if url.endswith("/actions/workflows"):
            return _Response(200, {"workflows": []})
        if url.endswith("/actions/runs"):
            return _Response(200, {"workflow_runs": []})
        if url.endswith("/dependency-graph/sbom"):
            return _Response(404)
        return _Response(200, [])


def test_github_headers_omit_empty_token_and_normalize_bearer(monkeypatch):
    monkeypatch.setattr(settings, "GITHUB_TOKEN", "")

    assert "Authorization" not in github_service._headers()
    assert github_service._headers(" Bearer test-token ")["Authorization"] == (
        "Bearer test-token"
    )
    with pytest.raises(github_service.GitHubAPIError) as error:
        github_service._headers("bad token")
    assert error.value.status_code == 400
    assert "token" in error.value.detail.lower()


def test_public_repository_retries_without_rejected_token(monkeypatch):
    _GitHubClient.calls = []
    monkeypatch.setattr(settings, "GITHUB_TOKEN", "")
    monkeypatch.setattr(github_service.httpx, "AsyncClient", _GitHubClient)

    result = asyncio.run(
        github_service.analyze_github_repo("owner/repo", "test-token")
    )

    assert result["full_name"] == "owner/repo"
    assert result["source_type"] == "GITHUB_REPO"
    assert _GitHubClient.calls[0][1]["Authorization"] == "Bearer test-token"
    assert all("Authorization" not in headers for _, headers in _GitHubClient.calls[1:])


def test_private_repository_reports_rejected_token(monkeypatch):
    class PrivateRepositoryClient(_GitHubClient):
        async def get(self, url, headers, params=None):
            self.calls.append((url, headers))
            if url.endswith("/repos/owner/repo"):
                return _Response(401 if headers.get("Authorization") else 404)
            return await super().get(url, headers, params)

    PrivateRepositoryClient.calls = []
    monkeypatch.setattr(github_service.httpx, "AsyncClient", PrivateRepositoryClient)

    with pytest.raises(github_service.GitHubAPIError) as error:
        asyncio.run(
            github_service.analyze_github_repo("owner/repo", "test-token")
        )

    assert error.value.status_code == 401
    assert "token validity" in error.value.detail


def test_private_repository_requires_contents_permission(monkeypatch):
    class LimitedPermissionClient(_GitHubClient):
        async def get(self, url, headers, params=None):
            self.calls.append((url, headers))
            if url.endswith("/repos/owner/repo"):
                return _Response(
                    200,
                    {
                        "default_branch": "main",
                        "full_name": "owner/repo",
                        "private": True,
                        "size": 1,
                    },
                )
            if "/git/trees/" in url:
                return _Response(404)
            return _Response(200, [])

    LimitedPermissionClient.calls = []
    monkeypatch.setattr(github_service.httpx, "AsyncClient", LimitedPermissionClient)

    with pytest.raises(github_service.GitHubAPIError) as error:
        asyncio.run(
            github_service.analyze_github_repo("owner/repo", "valid-token")
        )

    assert error.value.status_code == 403
    assert "Contents: read" in error.value.detail


def test_private_repository_analysis_uses_valid_token(monkeypatch):
    class AuthorizedPrivateClient(_GitHubClient):
        async def get(self, url, headers, params=None):
            self.calls.append((url, headers))
            if url.endswith("/repos/owner/repo"):
                return _Response(
                    200,
                    {
                        "default_branch": "main",
                        "full_name": "owner/repo",
                        "private": True,
                        "size": 1,
                    },
                )
            if "/git/trees/" in url:
                return _Response(
                    200,
                    {"tree": [{"path": "src/main.py", "type": "blob", "size": 20}]},
                )
            if "/contents/" in url:
                return _Response(200, text="def run():\n    return 1\n")
            return await super().get(url, headers, params)

    AuthorizedPrivateClient.calls = []
    monkeypatch.setattr(github_service.httpx, "AsyncClient", AuthorizedPrivateClient)

    result = asyncio.run(
        github_service.analyze_github_repo("owner/repo", "valid-token")
    )

    assert result["is_private"] is True
    assert result["file_tree"] == ["src/main.py"]
    assert all(
        headers.get("Authorization") == "Bearer valid-token"
        for _, headers in AuthorizedPrivateClient.calls
    )
