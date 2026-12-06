
"""API tests for image uploads, validation and photo privacy."""

import os

os.environ.setdefault(
    "JWT_SECRET_KEY",
    "test-secret-key-for-findit-ci-minimum-32-chars"
)

from io import BytesIO
from pathlib import Path

import pytest
from PIL import Image
from fastapi.testclient import TestClient

import main
from security import get_current_user, get_optional_current_user
from test_matching_notifications import FakeCursor, FakeConnection


@pytest.fixture
def client(monkeypatch, tmp_path):
    monkeypatch.setattr(main, "UPLOAD_DIR", tmp_path)

    def unexpected_connection():
        raise AssertionError("Unexpected database connection")

    monkeypatch.setattr(
        main, "get_db_connection", unexpected_connection
    )

    with TestClient(main.app) as test_client:
        yield test_client

    main.app.dependency_overrides.clear()


def authenticate(role="student", user_id=10):
    user = {
        "user_id": user_id,
        "full_name": "Test User",
        "email": "test@stu.istinye.edu.tr",
        "role": role,
        "is_active": True,
    }

    main.app.dependency_overrides[get_current_user] = lambda: user
    main.app.dependency_overrides[get_optional_current_user] = lambda: user


def make_image(image_format="JPEG", size=(40, 20), **options):
    buffer = BytesIO()

    with Image.new("RGB", size, "blue") as image:
        image.save(buffer, format=image_format, **options)

    return buffer.getvalue()


def upload(client, content, filename="test.jpg"):
    return client.post(
        "/items/upload-image",
        files={"file": (filename, content, "application/octet-stream")},
    )


def saved_image(response, tmp_path):
    image_url = response.json()["image_url"]
    return tmp_path / Path(image_url).name


@pytest.mark.parametrize(
    "image_format, extension",
    [
        ("JPEG", ".jpg"),
        ("PNG", ".png"),
        ("WEBP", ".webp"),
    ],
)
def test_valid_image_upload(client, tmp_path, image_format, extension):
    authenticate()

    response = upload(client, make_image(image_format))

    assert response.status_code == 201
    assert response.json()["message"] == "Image uploaded successfully"

    path = saved_image(response, tmp_path)

    assert path.is_file()
    assert path.name.startswith("10_")
    assert path.suffix == extension

    with Image.open(path) as image:
        assert image.format == image_format
        assert image.size == (40, 20)


def test_empty_file(client, tmp_path):
    authenticate()

    response = upload(client, b"")

    assert response.status_code == 400
    assert response.json()["detail"] == "Empty image file"
    assert not list(tmp_path.iterdir())


def test_invalid_image(client, tmp_path):
    authenticate()

    response = upload(client, b"not an image")

    assert response.status_code == 400
    assert response.json()["detail"] == "Invalid image file"
    assert not list(tmp_path.iterdir())


def test_unsupported_gif(client, tmp_path):
    authenticate()

    response = upload(client, make_image("GIF"), "test.gif")

    assert response.status_code == 415
    assert not list(tmp_path.iterdir())


def test_image_size_limit(client, tmp_path):
    authenticate()

    content = b"x" * (main.MAX_IMAGE_SIZE + 1)
    response = upload(client, content)

    assert response.status_code == 413
    assert not list(tmp_path.iterdir())


def test_processed_image_size_limit(client, monkeypatch, tmp_path):
    authenticate()

    content = make_image("JPEG")
    monkeypatch.setattr(main, "MAX_IMAGE_SIZE", len(content))

    def oversized_save(self, buffer, *args, **kwargs):
        buffer.write(b"x" * (main.MAX_IMAGE_SIZE + 1))

    monkeypatch.setattr(Image.Image, "save", oversized_save)

    response = upload(client, content)

    assert response.status_code == 413
    assert response.json()["detail"] == (
        "Processed image size must not exceed 5 MB"
    )
    assert not list(tmp_path.iterdir())


def test_image_dimension_limit(client, tmp_path):
    authenticate()

    content = make_image("PNG", size=(10000, 5001))
    response = upload(client, content, "large.png")

    assert response.status_code == 400
    assert response.json()["detail"] == "Image dimensions are too large"
    assert not list(tmp_path.iterdir())


def test_upload_requires_authentication(client, tmp_path):
    response = upload(client, make_image())

    assert response.status_code == 401
    assert not list(tmp_path.iterdir())


def test_missing_file(client):
    authenticate()

    response = client.post("/items/upload-image")

    assert response.status_code == 422


def test_exif_metadata_removed(client, tmp_path):
    authenticate()

    exif = Image.Exif()
    exif[271] = "Test Camera"
    exif[272] = "Test Model"
    exif[315] = "Private Author"

    response = upload(
        client, make_image("JPEG", exif=exif)
    )

    assert response.status_code == 201

    with Image.open(saved_image(response, tmp_path)) as image:
        assert len(image.getexif()) == 0


def test_gps_metadata_removed(client, tmp_path):
    authenticate()

    exif = Image.Exif()
    exif[34853] = {
        1: "N",
        2: (40.0, 0.0, 0.0),
        3: "E",
        4: (29.0, 0.0, 0.0),
    }

    content = make_image("JPEG", exif=exif)

    with Image.open(BytesIO(content)) as original:
        assert original.getexif().get_ifd(34853)

    response = upload(client, content)

    assert response.status_code == 201

    with Image.open(saved_image(response, tmp_path)) as image:
        assert not image.getexif().get_ifd(34853)


def test_exif_orientation_applied(client, tmp_path):
    authenticate()

    exif = Image.Exif()
    exif[274] = 6

    response = upload(
        client,
        make_image("JPEG", size=(40, 20), exif=exif),
    )

    assert response.status_code == 201

    with Image.open(saved_image(response, tmp_path)) as image:
        assert image.size == (20, 40)
        assert 274 not in image.getexif()


def test_mpo_converted_to_jpeg(client, tmp_path):
    authenticate()

    buffer = BytesIO()

    with Image.new("RGB", (40, 20), "blue") as first:
        with Image.new("RGB", (40, 20), "red") as second:
            first.save(
                buffer,
                format="MPO",
                save_all=True,
                append_images=[second],
            )

    content = buffer.getvalue()

    with Image.open(BytesIO(content)) as original:
        assert original.format == "MPO"

    response = upload(client, content, "test.mpo")

    assert response.status_code == 201

    path = saved_image(response, tmp_path)
    assert path.suffix == ".jpg"

    with Image.open(path) as image:
        assert image.format == "JPEG"


def test_unique_image_filenames(client, tmp_path):
    authenticate()

    first = upload(client, make_image())
    second = upload(client, make_image())

    assert first.status_code == 201
    assert second.status_code == 201
    assert first.json()["image_url"] != second.json()["image_url"]
    assert len(list(tmp_path.iterdir())) == 2


def mock_image_database(monkeypatch, rows):
    cursor = FakeCursor(fetchall_seq=[rows])
    connection = FakeConnection(cursor)

    monkeypatch.setattr(
        main, "get_db_connection", lambda: connection
    )


def create_saved_photo(tmp_path):
    filename = "10_test_photo.jpg"
    (tmp_path / filename).write_bytes(make_image())

    return f"/items/images/{filename}"


def test_public_photo_access(client, monkeypatch, tmp_path):
    url = create_saved_photo(tmp_path)

    mock_image_database(
        monkeypatch, [{"is_sensitive": False}]
    )

    response = client.get(url)

    assert response.status_code == 200
    assert response.headers["content-type"] == "image/jpeg"
    assert response.headers["cache-control"] == "private, no-store"
    assert response.headers["x-content-type-options"] == "nosniff"


@pytest.mark.parametrize("role", ["student", "staff"])
def test_sensitive_photo_access_denied(
    client, monkeypatch, tmp_path, role
):
    authenticate(role)
    url = create_saved_photo(tmp_path)

    mock_image_database(
        monkeypatch, [{"is_sensitive": True}]
    )

    response = client.get(url)

    assert response.status_code == 403


def test_sensitive_photo_anonymous_access_denied(
    client, monkeypatch, tmp_path
):
    url = create_saved_photo(tmp_path)

    mock_image_database(
        monkeypatch, [{"is_sensitive": True}]
    )

    response = client.get(url)

    assert response.status_code == 403


@pytest.mark.parametrize("role", ["officer", "admin"])
def test_sensitive_photo_authorized_access(
    client, monkeypatch, tmp_path, role
):
    authenticate(role)
    url = create_saved_photo(tmp_path)

    mock_image_database(
        monkeypatch, [{"is_sensitive": True}]
    )

    response = client.get(url)

    assert response.status_code == 200


def test_missing_photo(client):
    response = client.get("/items/images/missing.jpg")

    assert response.status_code == 404


def test_unlinked_photo(client, monkeypatch, tmp_path):
    url = create_saved_photo(tmp_path)

    mock_image_database(monkeypatch, [])

    response = client.get(url)

    assert response.status_code == 404


def test_invalid_photo_extension(client):
    response = client.get("/items/images/test.exe")

    assert response.status_code == 404


def test_shared_sensitive_photo_protected(
    client, monkeypatch, tmp_path
):
    authenticate("student")
    url = create_saved_photo(tmp_path)

    mock_image_database(
        monkeypatch,
        [
            {"is_sensitive": False},
            {"is_sensitive": True},
        ],
    )

    response = client.get(url)

    assert response.status_code == 403
