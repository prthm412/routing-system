from fastapi.testclient import TestClient

from app.config import Settings
from app.main import create_app

DEAD_REDIS = "redis://127.0.0.1:1/0"  # nothing listens on port 1


def _health(**overrides):
    settings = Settings(graph_path="/data/samples/tiny.graph", simulation_enabled=False, **overrides)
    with TestClient(create_app(settings)) as client:
        return client.get("/health")


def test_health_ok_when_database_and_redis_are_up():
    res = _health()
    assert res.status_code == 200
    assert res.json() == {
        "status": "ok",
        "database": "ok",
        "redis": "ok",
        "graph": {"nodes": 7, "edges": 13},
    }


def test_health_is_degraded_but_still_200_when_only_redis_is_down():
    res = _health(redis_url=DEAD_REDIS)
    assert res.status_code == 200
    assert res.json() == {
        "status": "degraded",
        "database": "ok",
        "redis": "unavailable",
        "graph": {"nodes": 7, "edges": 13},
    }


def test_health_is_503_when_only_the_database_is_down():
    res = _health(postgres_host="127.0.0.1", postgres_port=1)  # nothing listens here
    assert res.status_code == 503
    assert res.json() == {
        "status": "degraded",
        "database": "unavailable",
        "redis": "ok",
        "graph": {"nodes": 7, "edges": 13},
    }