"""API tests for item reporting, search, validation and storage management."""

import os

os.environ.setdefault(
    "JWT_SECRET_KEY",
    "test-secret-key-for-findit-ci-minimum-32-chars"
)

from datetime import date, timedelta
from uuid import UUID

import pytest
from fastapi.testclient import TestClient

import main
from security import get_current_user
from test_matching_notifications import FakeCursor, FakeConnection


@pytest.fixture
def client(monkeypatch):
    def unexpected_connection():
        raise AssertionError("Unexpected database connection")

    monkeypatch.setattr(
        main,
        "get_db_connection",
        unexpected_connection
    )

    with TestClient(main.app) as test_client:
        yield test_client

    main.app.dependency_overrides.clear()


def authenticate(role="student", user_id=10):
    main.app.dependency_overrides[get_current_user] = lambda: {
        "user_id": user_id,
        "full_name": "Test User",
        "email": "test@stu.istinye.edu.tr",
        "role": role,
        "is_active": True,
    }


def item_payload(**changes):
    payload = {
        "category_id": 1,
        "location_id": 1,
        "title": "Blue Headphones",
        "description": "Headphones reported in the library.",
        "item_type": "lost",
        "color": "Blue",
        "brand": "Sony",
        "event_date": date.today().isoformat(),
        "image_url": None,
    }

    payload.update(changes)
    return payload


def mock_database(
    monkeypatch,
    fetchone_seq=None,
    fetchall_seq=None,
    lastrowid=42
):
    cursor = FakeCursor(
        fetchone_seq=fetchone_seq,
        fetchall_seq=fetchall_seq,
        lastrowid=lastrowid,
    )

    connection = FakeConnection(cursor)

    monkeypatch.setattr(
        main,
        "get_db_connection",
        lambda: connection
    )

    return cursor, connection


def category_row(retention_days=365):
    return {
        "category_name": "Electronics",
        "retention_days": retention_days,
        "is_sensitive": False,
    }


def location_row():
    return {
        "location_id": 1,
        "building": "Main Building",
    }


# --- Item Creation Tests ---


def test_create_lost_item_success(client, monkeypatch):
    authenticate()

    cursor, connection = mock_database(
        monkeypatch,
        fetchone_seq=[
            category_row(),
            location_row(),
        ],
        fetchall_seq=[[]],
    )

    response = client.post(
        "/items",
        json=item_payload()
    )

    assert response.status_code == 201
    assert response.json()["item_id"] == 42
    assert response.json()["matches_found"] == 0
    assert connection.committed is True

    insert_params = next(
        params
        for query, params in cursor.executed
        if "INSERT INTO items" in query
    )

    assert insert_params[0] == 10
    assert insert_params[10] is None
    assert insert_params[11] is None


@pytest.mark.parametrize("retention_days", [365, 30])
def test_create_found_item_retention_and_qr(
    client,
    monkeypatch,
    retention_days
):
    authenticate()

    cursor, connection = mock_database(
        monkeypatch,
        fetchone_seq=[
            category_row(retention_days),
            location_row(),
        ],
        fetchall_seq=[[]],
    )

    response = client.post(
        "/items",
        json=item_payload(item_type="found")
    )

    assert response.status_code == 201
    assert connection.committed is True

    insert_params = next(
        params
        for query, params in cursor.executed
        if "INSERT INTO items" in query
    )

    qr_code = insert_params[10]
    retention_until = insert_params[11]

    assert UUID(qr_code).version == 4
    assert retention_until == (
        date.today() + timedelta(days=retention_days)
    )


@pytest.mark.parametrize("description", ["", "   ", "\t\n"])
def test_create_item_rejects_empty_description(
    client,
    description
):
    authenticate()

    response = client.post(
        "/items",
        json=item_payload(description=description)
    )

    assert response.status_code == 422
    assert response.json()["detail"] == (
        "Description cannot be empty"
    )


def test_create_item_rejects_future_date(client):
    authenticate()

    tomorrow = date.today() + timedelta(days=1)

    response = client.post(
        "/items",
        json=item_payload(
            event_date=tomorrow.isoformat()
        )
    )

    assert response.status_code == 422
    assert response.json()["detail"] == (
        "Event date cannot be in the future"
    )


def test_create_item_accepts_past_date(
    client,
    monkeypatch
):
    authenticate()

    cursor, connection = mock_database(
        monkeypatch,
        fetchone_seq=[
            category_row(),
            location_row(),
        ],
        fetchall_seq=[[]],
    )

    yesterday = date.today() - timedelta(days=1)

    response = client.post(
        "/items",
        json=item_payload(
            event_date=yesterday.isoformat()
        )
    )

    assert response.status_code == 201
    assert connection.committed is True


def test_create_item_category_not_found(
    client,
    monkeypatch
):
    authenticate()

    cursor, connection = mock_database(
        monkeypatch,
        fetchone_seq=[None]
    )

    response = client.post(
        "/items",
        json=item_payload(category_id=999999)
    )

    assert response.status_code == 404
    assert response.json()["detail"] == (
        "Category not found"
    )
    assert connection.rolled_back is True
    assert connection.committed is False


def test_create_item_location_not_found(
    client,
    monkeypatch
):
    authenticate()

    cursor, connection = mock_database(
        monkeypatch,
        fetchone_seq=[
            category_row(),
            None,
        ]
    )

    response = client.post(
        "/items",
        json=item_payload(location_id=999999)
    )

    assert response.status_code == 404
    assert response.json()["detail"] == (
        "Location not found"
    )
    assert connection.rolled_back is True
    assert connection.committed is False


def test_create_item_for_another_user_is_forbidden(
    client
):
    authenticate(user_id=10)

    response = client.post(
        "/items",
        json=item_payload(user_id=99)
    )

    assert response.status_code == 403
    assert response.json()["detail"] == (
        "Cannot create an item for another user"
    )


def test_create_item_requires_authentication(client):
    response = client.post(
        "/items",
        json=item_payload()
    )

    assert response.status_code == 401


# --- Search and Filtering Tests ---


def test_get_items_without_filters(
    client,
    monkeypatch
):
    rows = [
        {
            "item_id": 1,
            "title": "Blue Headphones",
        },
        {
            "item_id": 2,
            "title": "Black Backpack",
        },
    ]

    cursor, connection = mock_database(
        monkeypatch,
        fetchall_seq=[rows]
    )

    response = client.get("/items")

    assert response.status_code == 200
    assert response.json() == rows

    query, params = cursor.executed[0]

    assert params == ()
    assert " WHERE " not in query


@pytest.mark.parametrize(
    "url, expected_condition, expected_params",
    [
        (
            "/items?category=1",
            "i.category_id = %s",
            (1,),
        ),
        (
            "/items?location=2",
            "i.location_id = %s",
            (2,),
        ),
        (
            "/items?date_from=2026-11-01",
            "i.event_date >= %s",
            (date(2026, 11, 1),),
        ),
        (
            "/items?date_to=2026-11-30",
            "i.event_date <= %s",
            (date(2026, 11, 30),),
        ),
    ],
)
def test_get_items_individual_filters(
    client,
    monkeypatch,
    url,
    expected_condition,
    expected_params
):
    cursor, connection = mock_database(
        monkeypatch,
        fetchall_seq=[[]]
    )

    response = client.get(url)

    assert response.status_code == 200

    query, params = cursor.executed[0]

    assert expected_condition in query
    assert params == expected_params


def test_get_items_combined_filters(
    client,
    monkeypatch
):
    cursor, connection = mock_database(
        monkeypatch,
        fetchall_seq=[[]]
    )

    response = client.get(
        "/items",
        params={
            "category": 1,
            "location": 2,
            "date_from": "2026-11-01",
            "date_to": "2026-11-30",
        }
    )

    assert response.status_code == 200

    query, params = cursor.executed[0]

    assert "i.category_id = %s" in query
    assert "i.location_id = %s" in query
    assert "i.event_date >= %s" in query
    assert "i.event_date <= %s" in query

    assert params == (
        1,
        2,
        date(2026, 11, 1),
        date(2026, 11, 30),
    )

    assert query.count(" AND ") == 3


def test_get_items_invalid_date_range(client):
    response = client.get(
        "/items",
        params={
            "date_from": "2026-11-30",
            "date_to": "2026-11-01",
        }
    )

    assert response.status_code == 400
    assert response.json()["detail"] == (
        "date_from cannot be after date_to"
    )


@pytest.mark.parametrize(
    "params",
    [
        {"date_from": "invalid-date"},
        {"date_to": "2026-99-99"},
        {"category": "invalid"},
        {"location": "invalid"},
    ],
)
def test_get_items_invalid_parameters(client, params):
    response = client.get(
        "/items",
        params=params
    )

    assert response.status_code == 422


def test_get_items_no_matching_results(
    client,
    monkeypatch
):
    cursor, connection = mock_database(
        monkeypatch,
        fetchall_seq=[[]]
    )

    response = client.get(
        "/items?category=999999"
    )

    assert response.status_code == 200
    assert response.json() == []


def test_public_query_contains_sensitive_masking():
    query = " ".join(
        main.PUBLIC_ITEM_QUERY.split()
    )

    assert (
        "WHEN c.is_sensitive = TRUE "
        "THEN c.category_name"
    ) in query

    assert (
        "WHEN c.is_sensitive = TRUE "
        "THEN 'Sensitive item information is hidden.'"
    ) in query

    assert (
        "WHEN c.is_sensitive = TRUE THEN NULL "
        "ELSE i.brand"
    ) in query

    assert (
        "WHEN c.is_sensitive = TRUE THEN NULL "
        "ELSE i.image_url"
    ) in query


# --- Registration Validation Test ---


def test_registration_rejects_external_email(client):
    response = client.post(
        "/auth/register",
        json={
            "full_name": "Example Student",
            "email": "student@example.com",
            "password": "TestPassword123",
            "role": "student",
        }
    )

    assert response.status_code == 422
    assert response.json()["detail"] == (
        "Only Istinye University email addresses are allowed"
    )


# --- Storage Management Tests ---


@pytest.mark.parametrize("role", ["officer", "admin"])
def test_update_storage_authorized(
    client,
    monkeypatch,
    role
):
    authenticate(role=role)

    cursor, connection = mock_database(
        monkeypatch,
        fetchone_seq=[
            {
                "item_id": 2,
                "item_type": "found",
            }
        ]
    )

    response = client.patch(
        "/items/2/storage",
        json={
            "storage_location": "Shelf A-03"
        }
    )

    assert response.status_code == 200
    assert response.json() == {
        "storage_location": "Shelf A-03"
    }

    assert connection.committed is True

    query, params = cursor.executed[-1]

    assert "UPDATE items" in query
    assert params == ("Shelf A-03", 2)


@pytest.mark.parametrize("role", ["student", "staff"])
def test_update_storage_forbidden(client, role):
    authenticate(role=role)

    response = client.patch(
        "/items/2/storage",
        json={
            "storage_location": "Shelf A-03"
        }
    )

    assert response.status_code == 403


def test_update_storage_requires_authentication(client):
    response = client.patch(
        "/items/2/storage",
        json={
            "storage_location": "Shelf A-03"
        }
    )

    assert response.status_code == 401


def test_update_storage_item_not_found(
    client,
    monkeypatch
):
    authenticate(role="officer")

    cursor, connection = mock_database(
        monkeypatch,
        fetchone_seq=[None]
    )

    response = client.patch(
        "/items/999999/storage",
        json={
            "storage_location": "Shelf A-03"
        }
    )

    assert response.status_code == 404
    assert response.json()["detail"] == "Item not found"
    assert connection.rolled_back is True
    assert connection.committed is False


@pytest.mark.parametrize(
    "storage_location",
    ["", "   ", "A" * 151]
)
def test_update_storage_invalid_input(
    client,
    storage_location
):
    authenticate(role="officer")

    response = client.patch(
        "/items/2/storage",
        json={
            "storage_location": storage_location
        }
    )

    assert response.status_code == 422


def test_update_storage_trims_whitespace(
    client,
    monkeypatch
):
    authenticate(role="officer")

    cursor, connection = mock_database(
        monkeypatch,
        fetchone_seq=[
            {
                "item_id": 2,
                "item_type": "found",
            }
        ]
    )

    response = client.patch(
        "/items/2/storage",
        json={
            "storage_location": "  Shelf B-05  "
        }
    )

    assert response.status_code == 200
    assert response.json()["storage_location"] == (
        "Shelf B-05"
    )

    assert cursor.executed[-1][1] == (
        "Shelf B-05",
        2,
    )

    assert connection.committed is True


def test_update_storage_rejects_lost_item(
    client,
    monkeypatch
):
    authenticate(role="officer")

    cursor, connection = mock_database(
        monkeypatch,
        fetchone_seq=[
            {
                "item_id": 1,
                "item_type": "lost",
            }
        ]
    )

    response = client.patch(
        "/items/1/storage",
        json={
            "storage_location": "Shelf A-03"
        }
    )

    assert response.status_code == 400
    assert response.json()["detail"] == (
        "Storage location can only be assigned to found items"
    )

    assert connection.rolled_back is True
    assert connection.committed is False