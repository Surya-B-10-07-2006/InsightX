import asyncio
import sys
from types import SimpleNamespace
from pathlib import Path

import pytest

BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from database import LocalCollection, MongoCollectionWrapper
from config import settings
from routers import ml as ml_router
from routers import collaboration as collaboration_router
from fastapi import HTTPException
from services.ml_engine import ml_service


class _Cursor:
    def __init__(self, documents):
        self.documents = documents

    async def to_list(self, length=None):
        return self.documents[:length]


class _MotorCollection:
    def __init__(self, documents=()):
        self.documents = [document.copy() for document in documents]

    async def find_one(self, query):
        return next(
            (
                document.copy()
                for document in self.documents
                if all(document.get(key) == value for key, value in query.items())
            ),
            None,
        )

    def find(self, query):
        return _Cursor(
            [
                document.copy()
                for document in self.documents
                if all(document.get(key) == value for key, value in query.items())
            ]
        )

    async def insert_one(self, document):
        self.documents.append(document.copy())
        return SimpleNamespace(inserted_id=document.get("_id"))

    async def update_one(self, query, update):
        target = next(
            (
                document
                for document in self.documents
                if all(document.get(key) == value for key, value in query.items())
            ),
            None,
        )
        if target is None:
            return SimpleNamespace(modified_count=0)
        for key, value in update.get("$set", update).items():
            path = key.split(".")
            nested = target
            for segment in path[:-1]:
                nested = nested.setdefault(segment, {})
            nested[path[-1]] = value
        return SimpleNamespace(modified_count=1)

    async def delete_one(self, query):
        return SimpleNamespace(deleted_count=0)


def _prediction(project_id, user_id):
    return {
        "id": project_id,
        "_id": project_id,
        "project_id": project_id,
        "user_id": user_id,
        "total_duration_ms": 1,
        "ml_results": {
            "overall_risk_score": 42,
            "primary_failure_type": "Architecture Drift",
        },
        "quality_fusion": {"grade": "B"},
        "architecture_risk": {"architecture_risk_index": 31},
    }


@pytest.mark.parametrize("adapter", ["local", "mongo"])
def test_ml_pipeline_persists_prediction_with_each_collection_adapter(
    adapter, monkeypatch, tmp_path
):
    project_id = "persist-test-project"
    user_id = "persist-test-user"
    project = {
        "id": project_id,
        "_id": project_id,
        "user_id": user_id,
        "name": "Persistence test project",
        "source_type": "GITHUB_REPO",
        "raw_files_with_content": [],
    }

    if adapter == "local":
        projects = LocalCollection("projects", str(tmp_path / "local"))
        predictions = LocalCollection("predictions", str(tmp_path / "local"))
        users = LocalCollection("users", str(tmp_path / "local"))
        asyncio.run(projects.insert_one(project))
    else:
        projects = MongoCollectionWrapper(_MotorCollection([project]))
        predictions = MongoCollectionWrapper(_MotorCollection())
        users = MongoCollectionWrapper(_MotorCollection())

    collections = {"projects": projects, "predictions": predictions, "users": users}
    monkeypatch.setattr(
        ml_router.db_manager, "get_collection", lambda name: collections[name]
    )
    monkeypatch.setattr(
        ml_router.pipeline_service,
        "run_pipeline",
        lambda **kwargs: _prediction(project_id, user_id),
    )

    result = asyncio.run(ml_router.run_ml_pipeline(project_id, user_id))

    assert result["status"] == "COMPLETED"
    stored = asyncio.run(predictions.find_one({"project_id": project_id}))
    assert stored["ml_results"]["overall_risk_score"] == 42


@pytest.mark.parametrize("adapter", ["local", "mongo"])
def test_change_request_writes_scope_risk_nested_for_each_adapter(
    adapter, monkeypatch, tmp_path
):
    project_id = "nested-risk-test"
    initial_prediction = {
        "id": project_id,
        "_id": project_id,
        "project_id": project_id,
        "user_id": "nested-risk-user",
        "ml_results": {"overall_risk_score": 50},
    }

    if adapter == "local":
        predictions = LocalCollection("predictions", str(tmp_path / "nested"))
        users = LocalCollection("users", str(tmp_path / "nested"))
        asyncio.run(predictions.insert_one(initial_prediction))
    else:
        predictions = MongoCollectionWrapper(_MotorCollection([initial_prediction]))
        users = MongoCollectionWrapper(_MotorCollection())

    collections = {"predictions": predictions, "users": users}
    monkeypatch.setattr(
        collaboration_router.db_manager,
        "get_collection",
        lambda name: collections[name],
    )

    async def allow_owner(project, user):
        return None

    monkeypatch.setattr(collaboration_router, "require_project_owner", allow_owner)
    request = collaboration_router.CommentRequest(
        project_id=project_id,
        content="Expand project scope",
        comment_type="CHANGE_REQUEST",
    )

    asyncio.run(collaboration_router.add_comment(request, "nested-risk-user"))

    stored = asyncio.run(predictions.find_one({"project_id": project_id}))
    assert stored["ml_results"]["overall_risk_score"] == 50
    assert stored["ml_results"]["scope_adjusted_risk"] == 52.5


def test_unknown_project_returns_404_without_creating_a_record(
    monkeypatch, tmp_path
):
    projects = LocalCollection("projects", str(tmp_path / "unknown"))
    monkeypatch.setattr(ml_router.db_manager, "get_collection", lambda _name: projects)
    monkeypatch.setattr(settings, "DEMO_MODE", False)

    with pytest.raises(HTTPException) as error:
        asyncio.run(ml_router._get_or_create_project("unknown-project", "test-user"))

    assert error.value.status_code == 404
    assert asyncio.run(projects.find_many()) == []


@pytest.mark.parametrize("demo_mode", [False, True])
def test_demo_project_creation_requires_demo_mode(
    demo_mode, monkeypatch, tmp_path
):
    projects = LocalCollection("projects", str(tmp_path / f"demo-{demo_mode}"))
    monkeypatch.setattr(ml_router.db_manager, "get_collection", lambda _name: projects)
    monkeypatch.setattr(settings, "DEMO_MODE", demo_mode)

    if demo_mode:
        project = asyncio.run(
            ml_router._get_or_create_project("demo_proj", "test-user")
        )
        assert project["is_demo"] is True
        assert len(asyncio.run(projects.find_many())) == 1
    else:
        with pytest.raises(HTTPException) as error:
            asyncio.run(ml_router._get_or_create_project("demo_proj", "test-user"))
        assert error.value.status_code == 404
        assert asyncio.run(projects.find_many()) == []


def test_ml_result_marks_synthetic_metrics_unmeasured():
    result = ml_service.predict_project_health(
        {
            "cyclomatic_complexity": 18,
            "dependency_coupling": 0.4,
            "lines_of_code": 1200,
            "defect_density": 0.8,
            "churn_rate": 0.2,
            "author_distribution_entropy": 0.3,
        },
        [],
    )

    assert result["model_source"] == "synthetic_benchmark"
    assert result["is_experimental"] is True
    performance = result["model_performance"]
    assert performance["model_source"] == result["model_source"]
    assert performance["measurement_reason"] == (
        "Not measured: model trained on synthetic data."
    )
    for metric in (
        "accuracy",
        "precision",
        "recall",
        "f1_score",
        "mae",
        "rmse",
        "roc_auc",
        "feature_drift_psi",
        "concept_drift_status",
    ):
        assert performance[metric] is None
    assert performance["calibration_points"] == []
    assert performance["prediction_vs_actual"] == []
