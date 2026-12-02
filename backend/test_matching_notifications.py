"""Unit and API tests for PR 1: Matching integration, /items/{id}/matches, and Notifications."""
import os
os.environ.setdefault("JWT_SECRET_KEY", "test-secret-key-for-findit-ci-minimum-32-chars")
from datetime import date, datetime

import pytest
from fastapi.testclient import TestClient

import main
from notifications import (
    DatabaseNotificationObserver,
    DomainEvent,
    NotificationSubject,
)
from security import get_current_user


class FakeCursor:
    def __init__(self, fetchone_seq=None, fetchall_seq=None, rowcount=1, lastrowid=1):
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


def _as_user(user_id=1, role="student"):
    return {
        "user_id": user_id,
        "full_name": f"Test {role.title()}",
        "email": f"{role}@stu.istinye.edu.tr",
        "role": role,
        "is_active": True,
    }


# --- Observer Pattern Tests ---

def test_observer_masks_sensitive_item_in_match_notification():
    subject = NotificationSubject()
    observer = DatabaseNotificationObserver()
    subject.attach(observer)

    cursor = FakeCursor()
    event = DomainEvent(
        event_type="MATCH_FOUND",
        recipient_user_id=5,
        payload={
            "lost_title": "My ID",
            "item_title": "Student ID - Ali Veli",
            "category_name": "ID Cards",
            "is_sensitive": True,
            "match_score": 88.5,
        },
    )

    notifications = subject.notify(event, cursor=cursor)
    assert len(notifications) == 1
    assert "ID Cards" in notifications[0].message
    assert "Ali Veli" not in notifications[0].message
    assert len(cursor.executed) == 1

    subject.detach(observer)
    assert subject.notify(event, cursor=cursor) == []


def test_observer_formats_claim_approved_and_rejected():
    observer = DatabaseNotificationObserver()

    approved = observer.build_notification(
        DomainEvent(
            event_type="CLAIM_APPROVED",
            recipient_user_id=2,
            payload={
                "item_title": "Black Wallet",
                "is_sensitive": False,
                "verification_note": "Verified at desk",
            },
        )
    )
    assert approved.title == "Ownership Claim Approved"
    assert "Verified at desk" in approved.message

    rejected = observer.build_notification(
        DomainEvent(
            event_type="CLAIM_REJECTED",
            recipient_user_id=3,
            payload={
                "item_title": "Black Wallet",
                "is_sensitive": False,
                "verification_note": "Proof did not match",
            },
        )
    )
    assert rejected.title == "Ownership Claim Rejected"
    assert "Proof did not match" in rejected.message


# --- GET /items/{id}/matches Tests ---

def test_get_item_matches_blocks_non_owner_student_with_403(client, monkeypatch):
    main.app.dependency_overrides[get_current_user] = lambda: _as_user(99, "student")
    fake_cursor = FakeCursor(
        fetchone_seq=[{"item_id": 1, "user_id": 10, "item_type": "lost"}]
    )
    monkeypatch.setattr(main, "get_db_connection", lambda: FakeConnection(fake_cursor))

    res = client.get("/items/1/matches")
    assert res.status_code == 403


def test_get_item_matches_returns_nested_item_and_masks_sensitive_for_owner(client, monkeypatch):
    main.app.dependency_overrides[get_current_user] = lambda: _as_user(10, "student")
    fake_cursor = FakeCursor(
        fetchone_seq=[{"item_id": 1, "user_id": 10, "item_type": "lost"}],
        fetchall_seq=[
            [
                {
                    "match_id": 7,
                    "match_score": 87.5,
                    "match_status": "pending",
                    "item_id": 12,
                    "color": "Black",
                    "title": "Black Leather Wallet",
                    "event_date": date(2026, 11, 27),
                    "image_url": "/items/images/2_secret.jpg",
                    "item_status": "matched",
                    "category_name": "Wallets",
                    "is_sensitive": 1,
                    "location_name": "Library",
                    "building": "Unknown",
                }
            ]
        ],
    )
    monkeypatch.setattr(main, "get_db_connection", lambda: FakeConnection(fake_cursor))

    res = client.get("/items/1/matches")
    assert res.status_code == 200
    data = res.json()
    assert len(data) == 1
    assert data[0]["match_id"] == 7
    assert data[0]["match_score"] == 87.5
    assert data[0]["status"] == "pending"
    assert data[0]["item"]["item_id"] == 12
    assert data[0]["item"]["title"] == "Wallets"
    assert data[0]["item"]["image_url"] is None
    assert data[0]["item"]["is_sensitive"] is True


# --- Notifications API Tests ---

def test_notifications_me_read_single_and_read_all(client, monkeypatch):
    main.app.dependency_overrides[get_current_user] = lambda: _as_user(10, "student")
    fake_cursor = FakeCursor(
        fetchone_seq=[{"notification_id": 1, "user_id": 10}],
        fetchall_seq=[
            [
                {
                    "notification_id": 1,
                    "title": "Potential Match Found",
                    "message": "Match found",
                    "is_read": 0,
                    "created_at": datetime(2026, 11, 30, 12, 0, 0),
                }
            ]
        ],
        rowcount=1,
    )
    fake_conn = FakeConnection(fake_cursor)
    monkeypatch.setattr(main, "get_db_connection", lambda: fake_conn)

    res_list = client.get("/notifications/me")
    assert res_list.status_code == 200
    assert res_list.json()[0]["is_read"] is False

    res_one = client.patch("/notifications/1/read")
    assert res_one.status_code == 200
    assert res_one.json()["is_read"] is True

    res_all = client.patch("/notifications/read-all")
    assert res_all.status_code == 200
    assert res_all.json()["updated_count"] == 1
    assert fake_conn.committed is True