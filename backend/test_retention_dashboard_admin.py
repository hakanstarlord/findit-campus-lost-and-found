"""API tests for PR 2: Retention, Disposal, Dashboard stats, and Admin endpoints."""

import os
os.environ.setdefault("JWT_SECRET_KEY", "test-secret-key-for-findit-ci-minimum-32-chars")

from datetime import date, timedelta

import pytest
from fastapi.testclient import TestClient

import main
from security import get_current_user


class FakeCursor:
    def __init__(self, fetchone_seq=None, fetchall_seq=None, rowcount=1, lastrowid=10):
        self._fetchone_seq = list(fetchone_seq or [])
        self._fetchall_seq = list(fetchall_seq or [])
        self.rowcount = rowcount
        self.lastrowid = lastrowid
        self.executed = []

    def execute(self, query, params=None):
        self.executed.append((query, params))

    def fetchone(self):
        return self._fetchone_seq.pop(0) if self._fetchone_seq else None

    def fetchall(self):
        return self._fetchall_seq.pop(0) if self._fetchall_seq else []

    def close(self):
        pass


class FakeConnection:
    def __init__(self, cursor: FakeCursor):
        self._cursor = cursor
        self.committed = False
        self.rolled_back = False

    def cursor(self, dictionary=True):
        return self._cursor

    def commit(self):
        self.committed = True

    def rollback(self):
        self.rolled_back = True

    def close(self):
        pass


@pytest.fixture
def client():
    yield TestClient(main.app)
    main.app.dependency_overrides.clear()


def _as_user(user_id=1, role="admin"):
    return {
        "user_id": user_id,
        "full_name": f"Test {role.title()}",
        "email": f"{role}@istinye.edu.tr",
        "role": role,
        "is_active": True,
    }


def test_retention_due_requires_officer_or_admin(client):
    main.app.dependency_overrides[get_current_user] = lambda: _as_user(5, "student")
    res = client.get("/retention/due")
    assert res.status_code == 403


def test_retention_due_includes_storage_location(client, monkeypatch):
    main.app.dependency_overrides[get_current_user] = lambda: _as_user(2, "officer")
    fake_cursor = FakeCursor(
        fetchall_seq=[
            [
                {
                    "item_id": 4,
                    "title": "Blue Umbrella",
                    "status": "open",
                    "event_date": date.today() - timedelta(days=35),
                    "retention_until": date.today() - timedelta(days=5),
                    "storage_location": "Shelf B-2",
                    "category_name": "Accessories",
                    "is_sensitive": 0,
                    "location_name": "Main Library",
                    "building": "Block A",
                }
            ]
        ]
    )
    monkeypatch.setattr(main, "get_db_connection", lambda: FakeConnection(fake_cursor))

    res = client.get("/retention/due")
    assert res.status_code == 200
    data = res.json()
    assert len(data) == 1
    assert data[0]["storage_location"] == "Shelf B-2"
    assert data[0]["is_sensitive"] is False


def test_dispose_rejects_unexpired_item_with_409(client, monkeypatch):
    main.app.dependency_overrides[get_current_user] = lambda: _as_user(2, "officer")
    future_date = date.today() + timedelta(days=5)
    fake_cursor = FakeCursor(
        fetchone_seq=[
            {
                "item_id": 1,
                "item_type": "found",
                "status": "open",
                "retention_until": future_date,
                "is_sensitive": 0,
            }
        ]
    )
    monkeypatch.setattr(main, "get_db_connection", lambda: FakeConnection(fake_cursor))

    res = client.patch("/items/1/dispose", json={"disposal_outcome": "destroyed"})
    assert res.status_code == 409


def test_dispose_blocks_sensitive_item_unless_handed_to_authority(client, monkeypatch):
    main.app.dependency_overrides[get_current_user] = lambda: _as_user(2, "officer")
    past_date = date.today() - timedelta(days=2)
    fake_cursor = FakeCursor(
        fetchone_seq=[
            {
                "item_id": 1,
                "item_type": "found",
                "status": "open",
                "retention_until": past_date,
                "is_sensitive": 1,
            }
        ]
    )
    monkeypatch.setattr(main, "get_db_connection", lambda: FakeConnection(fake_cursor))

    res = client.patch("/items/1/dispose", json={"disposal_outcome": "donated"})
    assert res.status_code == 400


def test_dispose_closes_expired_item_via_state_pattern(client, monkeypatch):
    main.app.dependency_overrides[get_current_user] = lambda: _as_user(2, "officer")
    past_date = date.today() - timedelta(days=1)
    fake_cursor = FakeCursor(
        fetchone_seq=[
            {
                "item_id": 1,
                "item_type": "found",
                "status": "matched",
                "retention_until": past_date,
                "is_sensitive": 1,
            },
            None,  # no active claims
        ]
    )
    fake_conn = FakeConnection(fake_cursor)
    monkeypatch.setattr(main, "get_db_connection", lambda: fake_conn)

    res = client.patch(
        "/items/1/dispose",
        json={"disposal_outcome": "handed_to_authority"},
    )
    assert res.status_code == 200
    assert res.json()["status"] == "closed"
    assert res.json()["disposal_outcome"] == "handed_to_authority"
    assert fake_conn.committed is True


def test_dashboard_stats_returns_null_avg_when_no_handovers(client, monkeypatch):
    main.app.dependency_overrides[get_current_user] = lambda: _as_user(2, "officer")
    fake_cursor = FakeCursor(
        fetchone_seq=[
            {
                "total_items": 5,
                "lost_items": 2,
                "found_items": 3,
                "open_items": 3,
                "matched_items": 2,
                "claimed_items": 0,
                "returned_items": 0,
                "closed_items": 0,
                "retention_due_count": 1,
            },
            {"pending_claims": 1},
            {
                "total_handovers": 0,
                "handed_over_this_week": None,
                "avg_return_days": None,
            },
        ]
    )
    monkeypatch.setattr(main, "get_db_connection", lambda: FakeConnection(fake_cursor))

    res = client.get("/dashboard/stats")
    assert res.status_code == 200
    data = res.json()
    assert data["handed_over_this_week"] == 0
    assert data["avg_return_days"] is None


def test_create_location_defaults_blank_building_to_unknown(client, monkeypatch):
    main.app.dependency_overrides[get_current_user] = lambda: _as_user(1, "admin")
    fake_cursor = FakeCursor(lastrowid=9)
    fake_conn = FakeConnection(fake_cursor)
    monkeypatch.setattr(main, "get_db_connection", lambda: fake_conn)

    res = client.post("/locations", json={"location_name": "Garden Bench", "building": "   "})
    assert res.status_code == 201
    assert res.json()["building"] == "Unknown"


def test_admin_cannot_deactivate_self(client):
    main.app.dependency_overrides[get_current_user] = lambda: _as_user(1, "admin")
    res = client.patch("/users/1", json={"is_active": False})
    assert res.status_code == 400