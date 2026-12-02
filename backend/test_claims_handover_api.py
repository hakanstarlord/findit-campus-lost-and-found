
"""API tests for claim, verification and handover operations (Issue #13)."""

import os

os.environ.setdefault(
    "JWT_SECRET_KEY",
    "test-secret-key-for-findit-ci-minimum-32-chars"
)

from datetime import datetime

import pytest
from fastapi.testclient import TestClient

import main
from security import get_current_user
from test_matching_notifications import FakeCursor, FakeConnection


# --------------------------------------------------
# Test fixtures and helpers
# --------------------------------------------------

@pytest.fixture
def client(monkeypatch):
    def unexpected_db_connection():
        pytest.fail("Unexpected database connection")

    monkeypatch.setattr(
        main,
        "get_db_connection",
        unexpected_db_connection
    )

    with TestClient(main.app) as test_client:
        yield test_client

    main.app.dependency_overrides.clear()


def login_as(user_id=10, role="student"):
    main.app.dependency_overrides[get_current_user] = lambda: {
        "user_id": user_id,
        "full_name": "Test User",
        "email": "test@stu.istinye.edu.tr",
        "role": role,
        "is_active": True,
    }


def mock_db(
    monkeypatch,
    fetchone_seq=None,
    fetchall_seq=None,
    lastrowid=1
):
    cursor = FakeCursor(
        fetchone_seq=fetchone_seq,
        fetchall_seq=fetchall_seq,
        lastrowid=lastrowid
    )

    connection = FakeConnection(cursor)

    monkeypatch.setattr(
        main,
        "get_db_connection",
        lambda: connection
    )

    return cursor, connection


def found_item(status="open", owner_id=20):
    return {
        "item_id": 1,
        "user_id": owner_id,
        "item_type": "found",
        "status": status,
    }


def verification_item(status="open"):
    return {
        "item_id": 1,
        "title": "Black Backpack",
        "status": status,
        "category_name": "Bags",
        "is_sensitive": False,
    }


def claim_row(status="pending", claimant_id=10):
    return {
        "claim_id": 5,
        "status": status,
        "claimant_id": claimant_id,
    }


def handover_item(
    status="claimed",
    item_type="found",
    qr_code="test-qr-123"
):
    return {
        "item_id": 1,
        "item_type": item_type,
        "status": status,
        "qr_code": qr_code,
    }


def claim_payload():
    return {
        "item_id": 1,
        "proof_description": "My black backpack has a red keychain."
    }


def verification_payload(status="approved"):
    return {
        "status": status,
        "verification_note": "Ownership evidence reviewed."
    }


def handover_payload(qr_code="test-qr-123"):
    return {
        "qr_code": qr_code,
        "handover_note": "Item delivered to its owner."
    }


def assert_rollback(connection):
    assert connection.rolled_back is True
    assert connection.committed is False


def sql_operations(cursor, operation):
    return [
        (query, params)
        for query, params in cursor.executed
        if " ".join(query.split()).upper().startswith(operation)
    ]


# --------------------------------------------------
# Claim creation tests
# --------------------------------------------------

@pytest.mark.parametrize("role", ["student", "staff"])
def test_create_claim_success(client, monkeypatch, role):
    login_as(role=role)

    cursor, connection = mock_db(
        monkeypatch,
        fetchone_seq=[found_item(), None],
        lastrowid=5
    )

    response = client.post("/claims", json=claim_payload())

    assert response.status_code == 201
    assert response.json()["claim_id"] == 5
    assert response.json()["status"] == "pending"
    assert connection.committed is True
    assert connection.rolled_back is False

    inserts = sql_operations(cursor, "INSERT INTO CLAIMS")

    assert len(inserts) == 1
    assert inserts[0][1] == (
        1,
        10,
        claim_payload()["proof_description"]
    )

    assert any(
        "FOR UPDATE" in query.upper()
        for query, _ in cursor.executed
    )


def test_create_claim_for_matched_item(client, monkeypatch):
    login_as()

    _, connection = mock_db(
        monkeypatch,
        fetchone_seq=[found_item(status="matched"), None]
    )

    response = client.post("/claims", json=claim_payload())

    assert response.status_code == 201
    assert connection.committed is True


def test_create_claim_missing_item(client, monkeypatch):
    login_as()

    cursor, connection = mock_db(
        monkeypatch,
        fetchone_seq=[None]
    )

    response = client.post("/claims", json=claim_payload())

    assert response.status_code == 404
    assert response.json()["detail"] == "Item not found"
    assert not sql_operations(cursor, "INSERT")
    assert_rollback(connection)


def test_create_claim_for_lost_item(client, monkeypatch):
    login_as()

    item = found_item()
    item["item_type"] = "lost"

    cursor, connection = mock_db(
        monkeypatch,
        fetchone_seq=[item]
    )

    response = client.post("/claims", json=claim_payload())

    assert response.status_code == 400
    assert not sql_operations(cursor, "INSERT")
    assert_rollback(connection)


@pytest.mark.parametrize(
    "status",
    ["claimed", "returned", "closed"]
)
def test_create_claim_for_unavailable_item(
    client, monkeypatch, status
):
    login_as()

    cursor, connection = mock_db(
        monkeypatch,
        fetchone_seq=[found_item(status=status)]
    )

    response = client.post("/claims", json=claim_payload())

    assert response.status_code == 400
    assert not sql_operations(cursor, "INSERT")
    assert_rollback(connection)


def test_create_claim_for_own_report(client, monkeypatch):
    login_as(user_id=10)

    cursor, connection = mock_db(
        monkeypatch,
        fetchone_seq=[found_item(owner_id=10)]
    )

    response = client.post("/claims", json=claim_payload())

    assert response.status_code == 400
    assert response.json()["detail"] == (
        "You cannot claim your own report"
    )
    assert not sql_operations(cursor, "INSERT")
    assert_rollback(connection)


def test_create_duplicate_claim(client, monkeypatch):
    login_as()

    cursor, connection = mock_db(
        monkeypatch,
        fetchone_seq=[found_item(), {"claim_id": 8}]
    )

    response = client.post("/claims", json=claim_payload())

    assert response.status_code == 409
    assert response.json()["detail"] == "Claim already exists"
    assert not sql_operations(cursor, "INSERT")
    assert_rollback(connection)


@pytest.mark.parametrize(
    "proof",
    ["", "short", " " * 20, "x" * 2001]
)
def test_create_claim_invalid_proof(client, proof):
    login_as()

    response = client.post(
        "/claims",
        json={"item_id": 1, "proof_description": proof}
    )

    assert response.status_code == 422


@pytest.mark.parametrize("item_id", [0, -1])
def test_create_claim_invalid_item_id(client, item_id):
    login_as()

    payload = claim_payload()
    payload["item_id"] = item_id

    response = client.post("/claims", json=payload)

    assert response.status_code == 422


def test_create_claim_without_authentication(client):
    response = client.post("/claims", json=claim_payload())

    assert response.status_code == 401


# --------------------------------------------------
# Claim listing and detail tests
# --------------------------------------------------

def test_get_my_claims(client, monkeypatch):
    login_as(user_id=10)

    rows = [{
        "claim_id": 5,
        "claimant_id": 10,
        "status": "pending",
        "item_title": "Black Backpack"
    }]

    cursor, _ = mock_db(
        monkeypatch,
        fetchall_seq=[rows]
    )

    response = client.get("/claims/me")

    assert response.status_code == 200
    assert response.json() == rows

    query, params = cursor.executed[0]

    assert "WHERE c.claimant_id = %s" in query
    assert params == (10,)
    assert "cat.is_sensitive" in query


@pytest.mark.parametrize("role", ["officer", "admin"])
def test_get_all_claims_authorized(client, monkeypatch, role):
    login_as(user_id=30, role=role)

    rows = [{"claim_id": 5, "status": "pending"}]

    _, _ = mock_db(
        monkeypatch,
        fetchall_seq=[rows]
    )

    response = client.get("/claims")

    assert response.status_code == 200
    assert response.json() == rows


@pytest.mark.parametrize("role", ["student", "staff"])
def test_get_all_claims_forbidden(client, role):
    login_as(role=role)

    response = client.get("/claims")

    assert response.status_code == 403


@pytest.mark.parametrize(
    "user_id, role",
    [(10, "student"), (30, "officer"), (40, "admin")]
)
def test_get_claim_detail_authorized(
    client, monkeypatch, user_id, role
):
    login_as(user_id=user_id, role=role)

    row = claim_row()

    _, _ = mock_db(
        monkeypatch,
        fetchone_seq=[row]
    )

    response = client.get("/claims/5")

    assert response.status_code == 200
    assert response.json() == row


def test_get_other_users_claim_forbidden(client, monkeypatch):
    login_as(user_id=99)

    _, _ = mock_db(
        monkeypatch,
        fetchone_seq=[claim_row()]
    )

    response = client.get("/claims/5")

    assert response.status_code == 403


def test_get_missing_claim(client, monkeypatch):
    login_as()

    _, _ = mock_db(
        monkeypatch,
        fetchone_seq=[None]
    )

    response = client.get("/claims/999")

    assert response.status_code == 404


@pytest.mark.parametrize(
    "path",
    ["/claims/me", "/claims", "/claims/5"]
)
def test_claim_read_requires_authentication(client, path):
    response = client.get(path)

    assert response.status_code == 401


# --------------------------------------------------
# Claim verification tests
# --------------------------------------------------

@pytest.mark.parametrize("role", ["officer", "admin"])
def test_approve_claim_success(client, monkeypatch, role):
    login_as(user_id=30, role=role)

    cursor, connection = mock_db(
        monkeypatch,
        fetchone_seq=[
            {"item_id": 1},
            verification_item(),
            claim_row(),
            None
        ],
        fetchall_seq=[[{"claimant_id": 11}]]
    )

    response = client.patch(
        "/claims/5/verify",
        json=verification_payload()
    )

    assert response.status_code == 200
    assert response.json()["status"] == "approved"
    assert connection.committed is True
    assert connection.rolled_back is False

    claim_updates = sql_operations(cursor, "UPDATE CLAIMS")

    assert claim_updates[0][1] == (
        "approved",
        30,
        "Ownership evidence reviewed.",
        5
    )

    item_updates = sql_operations(cursor, "UPDATE ITEMS")

    assert len(item_updates) == 1
    assert item_updates[0][1] == ("claimed", 1)

    assert len(claim_updates) == 2
    assert claim_updates[1][1] == (30, 1, 5)


def test_reject_claim_success(client, monkeypatch):
    login_as(user_id=30, role="officer")

    cursor, connection = mock_db(
        monkeypatch,
        fetchone_seq=[
            {"item_id": 1},
            verification_item(),
            claim_row()
        ]
    )

    response = client.patch(
        "/claims/5/verify",
        json=verification_payload("rejected")
    )

    assert response.status_code == 200
    assert response.json()["status"] == "rejected"
    assert connection.committed is True

    updates = sql_operations(cursor, "UPDATE CLAIMS")

    assert updates[0][1] == (
        "rejected",
        30,
        "Ownership evidence reviewed.",
        5
    )

    assert not sql_operations(cursor, "UPDATE ITEMS")


@pytest.mark.parametrize("role", ["student", "staff"])
def test_verify_claim_forbidden(client, role):
    login_as(role=role)

    response = client.patch(
        "/claims/5/verify",
        json=verification_payload()
    )

    assert response.status_code == 403


def test_verify_claim_without_authentication(client):
    response = client.patch(
        "/claims/5/verify",
        json=verification_payload()
    )

    assert response.status_code == 401


@pytest.mark.parametrize(
    "payload",
    [
        {"status": "pending", "verification_note": "Reviewed"},
        {"status": "approved", "verification_note": ""},
        {"status": "approved", "verification_note": "   "},
        {"status": "approved", "verification_note": "x" * 2001},
        {"status": "approved"}
    ]
)
def test_verify_claim_invalid_payload(client, payload):
    login_as(user_id=30, role="officer")

    response = client.patch("/claims/5/verify", json=payload)

    assert response.status_code == 422


@pytest.mark.parametrize(
    "rows",
    [
        [None],
        [{"item_id": 1}, None],
        [{"item_id": 1}, verification_item(), None]
    ]
)
def test_verify_claim_missing_record(client, monkeypatch, rows):
    login_as(user_id=30, role="officer")

    cursor, connection = mock_db(
        monkeypatch,
        fetchone_seq=rows
    )

    response = client.patch(
        "/claims/5/verify",
        json=verification_payload()
    )

    assert response.status_code == 404
    assert not sql_operations(cursor, "UPDATE")
    assert_rollback(connection)


def test_verify_own_claim_forbidden(client, monkeypatch):
    login_as(user_id=10, role="officer")

    cursor, connection = mock_db(
        monkeypatch,
        fetchone_seq=[
            {"item_id": 1},
            verification_item(),
            claim_row(claimant_id=10)
        ]
    )

    response = client.patch(
        "/claims/5/verify",
        json=verification_payload()
    )

    assert response.status_code == 403
    assert not sql_operations(cursor, "UPDATE")
    assert_rollback(connection)


@pytest.mark.parametrize("status", ["approved", "rejected"])
def test_verify_already_reviewed_claim(
    client, monkeypatch, status
):
    login_as(user_id=30, role="officer")

    cursor, connection = mock_db(
        monkeypatch,
        fetchone_seq=[
            {"item_id": 1},
            verification_item(),
            claim_row(status=status)
        ]
    )

    response = client.patch(
        "/claims/5/verify",
        json=verification_payload()
    )

    assert response.status_code == 409
    assert not sql_operations(cursor, "UPDATE")
    assert_rollback(connection)


@pytest.mark.parametrize(
    "status",
    ["claimed", "returned", "closed"]
)
def test_approve_claim_invalid_item_state(
    client, monkeypatch, status
):
    login_as(user_id=30, role="officer")

    cursor, connection = mock_db(
        monkeypatch,
        fetchone_seq=[
            {"item_id": 1},
            verification_item(status=status),
            claim_row()
        ]
    )

    response = client.patch(
        "/claims/5/verify",
        json=verification_payload()
    )

    assert response.status_code == 409
    assert not sql_operations(cursor, "UPDATE")
    assert_rollback(connection)


def test_approve_claim_when_another_is_approved(
    client, monkeypatch
):
    login_as(user_id=30, role="officer")

    cursor, connection = mock_db(
        monkeypatch,
        fetchone_seq=[
            {"item_id": 1},
            verification_item(),
            claim_row(),
            {"claim_id": 8}
        ]
    )

    response = client.patch(
        "/claims/5/verify",
        json=verification_payload()
    )

    assert response.status_code == 409
    assert response.json()["detail"] == (
        "Another claim is already approved"
    )
    assert not sql_operations(cursor, "UPDATE")
    assert_rollback(connection)


# --------------------------------------------------
# Handover tests
# --------------------------------------------------

@pytest.mark.parametrize("role", ["officer", "admin"])
def test_handover_success(client, monkeypatch, role):
    login_as(user_id=30, role=role)

    cursor, connection = mock_db(
        monkeypatch,
        fetchone_seq=[
            {"item_id": 1},
            handover_item(),
            claim_row(status="approved"),
            None,
            {
                "handover_id": 9,
                "handover_date": datetime(2026, 12, 2, 10, 0)
            }
        ],
        lastrowid=9
    )

    response = client.post(
        "/claims/5/handover",
        json=handover_payload()
    )

    assert response.status_code == 201
    assert response.json()["handover_id"] == 9
    assert "handover_date" in response.json()
    assert connection.committed is True
    assert connection.rolled_back is False

    inserts = sql_operations(cursor, "INSERT INTO HANDOVERS")

    assert len(inserts) == 1
    assert inserts[0][1] == (
        5,
        30,
        "Item delivered to its owner."
    )

    updates = sql_operations(cursor, "UPDATE ITEMS")

    assert len(updates) == 1
    assert updates[0][1] == ("returned", 1)


@pytest.mark.parametrize("role", ["student", "staff"])
def test_handover_forbidden(client, role):
    login_as(role=role)

    response = client.post(
        "/claims/5/handover",
        json=handover_payload()
    )

    assert response.status_code == 403


def test_handover_without_authentication(client):
    response = client.post(
        "/claims/5/handover",
        json=handover_payload()
    )

    assert response.status_code == 401


@pytest.mark.parametrize(
    "payload",
    [
        {},
        {"qr_code": ""},
        {"qr_code": "   "},
        {"qr_code": "x" * 256},
        {"qr_code": "valid", "handover_note": "x" * 2001}
    ]
)
def test_handover_invalid_payload(client, payload):
    login_as(user_id=30, role="officer")

    response = client.post("/claims/5/handover", json=payload)

    assert response.status_code == 422


@pytest.mark.parametrize(
    "rows",
    [
        [None],
        [{"item_id": 1}, None],
        [{"item_id": 1}, handover_item(), None]
    ]
)
def test_handover_missing_record(client, monkeypatch, rows):
    login_as(user_id=30, role="officer")

    cursor, connection = mock_db(
        monkeypatch,
        fetchone_seq=rows
    )

    response = client.post(
        "/claims/5/handover",
        json=handover_payload()
    )

    assert response.status_code == 404
    assert not sql_operations(cursor, "INSERT")
    assert_rollback(connection)


@pytest.mark.parametrize("status", ["pending", "rejected"])
def test_handover_unapproved_claim(client, monkeypatch, status):
    login_as(user_id=30, role="officer")

    cursor, connection = mock_db(
        monkeypatch,
        fetchone_seq=[
            {"item_id": 1},
            handover_item(),
            claim_row(status=status)
        ]
    )

    response = client.post(
        "/claims/5/handover",
        json=handover_payload()
    )

    assert response.status_code == 409
    assert not sql_operations(cursor, "INSERT")
    assert_rollback(connection)


def test_handover_own_claim_forbidden(client, monkeypatch):
    login_as(user_id=10, role="officer")

    cursor, connection = mock_db(
        monkeypatch,
        fetchone_seq=[
            {"item_id": 1},
            handover_item(),
            claim_row(status="approved", claimant_id=10)
        ]
    )

    response = client.post(
        "/claims/5/handover",
        json=handover_payload()
    )

    assert response.status_code == 403
    assert not sql_operations(cursor, "INSERT")
    assert_rollback(connection)


@pytest.mark.parametrize(
    "status",
    ["open", "matched", "returned", "closed"]
)
def test_handover_invalid_item_state(
    client, monkeypatch, status
):
    login_as(user_id=30, role="officer")

    cursor, connection = mock_db(
        monkeypatch,
        fetchone_seq=[
            {"item_id": 1},
            handover_item(status=status),
            claim_row(status="approved")
        ]
    )

    response = client.post(
        "/claims/5/handover",
        json=handover_payload()
    )

    assert response.status_code == 409
    assert not sql_operations(cursor, "INSERT")
    assert_rollback(connection)


def test_handover_lost_item(client, monkeypatch):
    login_as(user_id=30, role="officer")

    cursor, connection = mock_db(
        monkeypatch,
        fetchone_seq=[
            {"item_id": 1},
            handover_item(item_type="lost"),
            claim_row(status="approved")
        ]
    )

    response = client.post(
        "/claims/5/handover",
        json=handover_payload()
    )

    assert response.status_code == 409
    assert not sql_operations(cursor, "INSERT")
    assert_rollback(connection)


@pytest.mark.parametrize("stored_qr", ["different-qr", None])
def test_handover_wrong_or_missing_qr(
    client, monkeypatch, stored_qr
):
    login_as(user_id=30, role="officer")

    cursor, connection = mock_db(
        monkeypatch,
        fetchone_seq=[
            {"item_id": 1},
            handover_item(qr_code=stored_qr),
            claim_row(status="approved")
        ]
    )

    response = client.post(
        "/claims/5/handover",
        json=handover_payload()
    )

    assert response.status_code == 400
    assert response.json()["detail"] == "QR does not match"
    assert not sql_operations(cursor, "INSERT")
    assert_rollback(connection)


def test_duplicate_handover(client, monkeypatch):
    login_as(user_id=30, role="officer")

    cursor, connection = mock_db(
        monkeypatch,
        fetchone_seq=[
            {"item_id": 1},
            handover_item(),
            claim_row(status="approved"),
            {"handover_id": 9}
        ]
    )

    response = client.post(
        "/claims/5/handover",
        json=handover_payload()
    )

    assert response.status_code == 409
    assert response.json()["detail"] == "Handover already exists"
    assert not sql_operations(cursor, "INSERT")
    assert_rollback(connection)
