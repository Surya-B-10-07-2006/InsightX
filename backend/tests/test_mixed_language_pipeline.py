import sys
from pathlib import Path

BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from fastapi import FastAPI
from fastapi.testclient import TestClient

from routers import github as github_router
from services.github_service import GitHubAPIError
from services.pipeline_service import pipeline_service


def test_pipeline_accepts_mixed_language_override():
    result = pipeline_service.run_pipeline(
        project_id="mixed-language-test",
        user_id="test-user",
        project_name="Mixed Language Project",
        filename="mixed-language-project",
        source_type="GITHUB_REPO",
        raw_files_with_content=[
            {"file": "src/main.py", "content": "def main():\n    return 1\n"},
            {"file": "src/App.java", "content": "class App { void run() {} }\n"},
            {"file": "src/app.js", "content": "function app() { return 1; }\n"},
        ],
        commits=[],
        declared_packages=[],
        base_metrics_override={
            "language": "Mixed (Python, JavaScript, Java)",
            "loc": 238,
        },
    )

    assert result["metrics"]["language"] == "Mixed (Python, JavaScript, Java)"


class _Collection:
    async def find_one(self, _query):
        return None

    async def insert_one(self, document):
        return document.get("id", "test-id")

    async def find_many(self, query):
        return []


def test_github_analyze_route_returns_200_for_mixed_language(monkeypatch):
    async def fake_analyze(repo_url, token=None):
        return {
            "metrics": {
                "lines_of_code": 238,
                "file_count": 3,
                "language": "Mixed (Python, JavaScript, Java)",
                "primary_language": "Mixed (Python, JavaScript, Java)",
            },
            "hotspots": [],
            "file_tree": ["src/main.py", "src/App.java", "src/app.js"],
            "parsed_files": [],
            "raw_files_with_content": [
                {"file": "src/main.py", "content": "def main():\n    return 1\n"},
            ],
            "raw_commits": [],
            "sbom_packages": [],
            "owner": "example",
            "repo": "mixed-repo",
            "full_name": "example/mixed-repo",
            "language": "Mixed (Python, JavaScript, Java)",
            "ci_status": "NO_CI",
        }

    def fake_pipeline(**kwargs):
        return {
            "ml_results": {
                "overall_risk_score": 50,
                "primary_failure_type": "Architecture Drift",
            },
            "quality_fusion": {"grade": "B"},
            "architecture_risk": {"architecture_risk_index": 50},
            "compliance_report": {"compliance_score": 70},
            "provenance_gate": {"gate_status": "PASSED"},
            "metrics": kwargs["base_metrics_override"],
        }

    monkeypatch.setattr(github_router, "analyze_github_repo", fake_analyze)
    monkeypatch.setattr(github_router.db_manager, "get_collection", lambda _name: _Collection())
    monkeypatch.setattr(github_router.pipeline_service, "run_pipeline", fake_pipeline)

    app = FastAPI()
    app.include_router(github_router.router)
    app.dependency_overrides[github_router.get_current_user_id] = lambda: "test-user"

    with TestClient(app) as client:
        response = client.post(
            "/api/github/analyze",
            json={"repo_url": "https://github.com/example/mixed-repo"},
        )

    assert response.status_code == 200
    assert response.json()["language"] == "Mixed (Python, JavaScript, Java)"


def test_github_analyze_route_returns_clear_auth_error(monkeypatch):
    async def reject_token(_repo_url, _token=None):
        raise GitHubAPIError(401, "GitHub rejected the configured token.")

    monkeypatch.setattr(github_router, "analyze_github_repo", reject_token)
    monkeypatch.setattr(
        github_router.db_manager,
        "get_collection",
        lambda _name: _Collection(),
    )

    app = FastAPI()
    app.include_router(github_router.router)
    app.dependency_overrides[github_router.get_current_user_id] = lambda: "test-user"

    with TestClient(app) as client:
        response = client.post(
            "/api/github/analyze",
            json={"repo_url": "https://github.com/example/repo"},
        )

    assert response.status_code == 401
    assert response.json()["detail"] == "GitHub rejected the configured token."
