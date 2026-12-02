"""FindIt backend application."""

from database import get_db_connection
from fastapi import FastAPI, HTTPException, Depends, UploadFile, File
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, EmailStr, Field, ConfigDict
from datetime import date, timedelta
from typing import Optional, Literal
from uuid import uuid4
from pathlib import Path
from fastapi.responses import FileResponse
from mysql.connector import IntegrityError
from security import get_optional_current_user
from PIL import Image, ImageOps, UnidentifiedImageError
from io import BytesIO
from item_state import ItemContext, InvalidStateTransition
from matching import ItemRecord, MatchingEngine
from notifications import DomainEvent, create_default_publisher

from security import (
    hash_password,
    verify_password,
    create_access_token,
    get_current_user,
    require_roles
)


app = FastAPI(title="FindIt API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173"
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"]
)

# Domain services
matching_engine = MatchingEngine()
notification_publisher = create_default_publisher()

# Image upload settings
UPLOAD_DIR = Path(__file__).resolve().parent / "uploads"
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)

MAX_IMAGE_SIZE = 5 * 1024 * 1024

ALLOWED_IMAGE_FORMATS = {
    "JPEG": ".jpg",
    "PNG": ".png",
    "WEBP": ".webp"
}


Color = Literal[
    "Black", "White", "Gray", "Blue",
    "Red", "Green", "Yellow", "Orange",
    "Purple", "Pink", "Brown", "Beige",
    "Multicolor", "Other"
]


# Home endpoint

@app.get("/")
def home():
    return {"message": "FindIt Backend is running"}


# Category endpoints

@app.get("/categories")
def get_categories():
    connection = get_db_connection()
    cursor = connection.cursor(dictionary=True)

    try:
        cursor.execute("SELECT * FROM categories")
        return cursor.fetchall()

    finally:
        cursor.close()
        connection.close()


# Location endpoints

@app.get("/locations")
def get_locations():
    connection = get_db_connection()
    cursor = connection.cursor(dictionary=True)

    try:
        cursor.execute("SELECT * FROM locations")
        return cursor.fetchall()

    finally:
        cursor.close()
        connection.close()


# Public item query with sensitive information filtering

PUBLIC_ITEM_QUERY = """
    SELECT
        i.item_id,
        i.user_id,
        i.category_id,
        i.location_id,
        CASE
            WHEN c.is_sensitive = TRUE
            THEN c.category_name
            ELSE i.title
        END AS title,
        CASE
            WHEN c.is_sensitive = TRUE
            THEN 'Sensitive item information is hidden.'
            ELSE i.description
        END AS description,
        i.item_type,
                i.color,
        CASE
            WHEN c.is_sensitive = TRUE THEN NULL
            ELSE i.brand
        END AS brand,
        i.event_date,
        CASE
            WHEN c.is_sensitive = TRUE THEN NULL
            ELSE i.image_url
        END AS image_url,
        i.status,
        i.created_at,
        c.category_name,
        c.is_sensitive,
        l.location_name,
        l.building
    FROM items i
    JOIN categories c
        ON i.category_id = c.category_id
    JOIN locations l
        ON i.location_id = l.location_id
"""


def _run_matching_for_new_item(cursor, new_item_row: dict, category: dict) -> int:
    """Compute matches for a newly created item, persist them, and notify lost-item owners."""
    new_record = ItemRecord.from_dict(new_item_row)
    opposite_type = "found" if new_record.item_type == "lost" else "lost"

    cursor.execute(
        """
        SELECT
            i.item_id,
            i.user_id,
            i.category_id,
            i.location_id,
            i.title,
            i.description,
            i.item_type,
            i.color,
            i.brand,
            i.event_date,
            i.status,
            l.building
        FROM items i
        JOIN locations l ON i.location_id = l.location_id
        WHERE i.item_type = %s
          AND i.category_id = %s
          AND i.status IN ('open', 'matched')
          AND i.item_id != %s
        """,
        (opposite_type, new_record.category_id, new_record.item_id),
    )
    candidate_rows = cursor.fetchall()
    if not candidate_rows:
        return 0

    candidates_by_id = {row["item_id"]: row for row in candidate_rows}
    matches_to_save = []

    if new_record.item_type == "lost":
        candidate_records = [ItemRecord.from_dict(r) for r in candidate_rows]
        matches_to_save = matching_engine.find_matches(new_record, candidate_records)
    else:
        for lost_row in candidate_rows:
            lost_record = ItemRecord.from_dict(lost_row)
            found_matches = matching_engine.find_matches(lost_record, [new_record])
            matches_to_save.extend(found_matches)

    created_count = 0
    for match in matches_to_save:
        cursor.execute(
            """
            INSERT IGNORE INTO matches (lost_item_id, found_item_id, match_score, status)
            VALUES (%s, %s, %s, 'pending')
            """,
            (match.lost_item_id, match.found_item_id, match.score),
        )
        if cursor.rowcount == 0:
            continue

        created_count += 1

        for target_id in (match.lost_item_id, match.found_item_id):
            if target_id == new_record.item_id:
                current_status = new_item_row["status"]
            else:
                current_status = candidates_by_id[target_id]["status"]

            if current_status == "open":
                next_status = ItemContext(current_status).match()
                cursor.execute(
                    "UPDATE items SET status = %s WHERE item_id = %s",
                    (next_status, target_id),
                )
                if target_id == new_record.item_id:
                    new_item_row["status"] = next_status
                else:
                    candidates_by_id[target_id]["status"] = next_status

        if new_record.item_type == "lost":
            lost_owner_id = new_item_row["user_id"]
            lost_title = new_item_row["title"]
            found_title = candidates_by_id[match.found_item_id]["title"]
        else:
            lost_row = candidates_by_id[match.lost_item_id]
            lost_owner_id = lost_row["user_id"]
            lost_title = lost_row["title"]
            found_title = new_item_row["title"]

        notification_publisher.notify(
            DomainEvent(
                event_type="MATCH_FOUND",
                recipient_user_id=lost_owner_id,
                payload={
                    "lost_item_id": match.lost_item_id,
                    "found_item_id": match.found_item_id,
                    "lost_title": lost_title,
                    "item_title": found_title,
                    "category_name": category["category_name"],
                    "is_sensitive": bool(category["is_sensitive"]),
                    "match_score": match.score,
                },
            ),
            cursor=cursor,
        )

    return created_count


# Item endpoints


@app.get("/items")
def get_items(
    category: int | None = None,
    location: int | None = None,
    date_from: date | None = None,
    date_to: date | None = None
):
    if date_from and date_to and date_from > date_to:
        raise HTTPException(
            status_code=400,
            detail="date_from cannot be after date_to"
        )

    query = PUBLIC_ITEM_QUERY
    conditions = []
    params = []

    if category is not None:
        conditions.append("i.category_id = %s")
        params.append(category)

    if location is not None:
        conditions.append("i.location_id = %s")
        params.append(location)

    if date_from is not None:
        conditions.append("i.event_date >= %s")
        params.append(date_from)

    if date_to is not None:
        conditions.append("i.event_date <= %s")
        params.append(date_to)

    if conditions:
        query += " WHERE " + " AND ".join(conditions)

    connection = get_db_connection()
    cursor = connection.cursor(dictionary=True)

    try:
        cursor.execute(query, tuple(params))
        return cursor.fetchall()

    finally:
        cursor.close()
        connection.close()



@app.get("/items/{item_id}")
def get_item(
    item_id: int,
    current_user: dict | None = Depends(get_optional_current_user)
):
    connection = get_db_connection()
    cursor = connection.cursor(dictionary=True)

    try:
        cursor.execute(
            PUBLIC_ITEM_QUERY + " WHERE i.item_id = %s",
            (item_id,)
        )

        item = cursor.fetchone()

        if item is None:
            raise HTTPException(
                status_code=404,
                detail="Item not found"
            )

        if current_user and current_user["role"] in ("officer", "admin"):
            cursor.execute(
                "SELECT description, qr_code, storage_location, retention_until, image_url FROM items WHERE item_id = %s",
                (item_id,)
            )
            original_item = cursor.fetchone()

            if original_item:
                item["description"] = original_item["description"]
                item["qr_code"] = original_item["qr_code"]
                item["storage_location"] = original_item["storage_location"]
                item["retention_until"] = original_item["retention_until"]
                item["image_url"] = original_item["image_url"]

        return item

    finally:
        cursor.close()
        connection.close()


@app.get("/items/{item_id}/matches")
def get_item_matches(
    item_id: int,
    current_user: dict = Depends(get_current_user),
):
    connection = get_db_connection()
    cursor = connection.cursor(dictionary=True)

    try:
        cursor.execute(
            "SELECT item_id, user_id, item_type FROM items WHERE item_id = %s",
            (item_id,),
        )
        item = cursor.fetchone()

        if item is None:
            raise HTTPException(status_code=404, detail="Item not found")

        is_privileged = current_user["role"] in ("officer", "admin")
        if item["user_id"] != current_user["user_id"] and not is_privileged:
            raise HTTPException(status_code=403, detail="Access denied")

        if item["item_type"] == "lost":
            join_condition = "m.found_item_id = i.item_id"
            where_column = "m.lost_item_id"
        else:
            join_condition = "m.lost_item_id = i.item_id"
            where_column = "m.found_item_id"

        cursor.execute(
            f"""
            SELECT
                m.match_id,
                m.match_score,
                m.status AS match_status,
                i.item_id,
                i.title,
                i.event_date,
                i.image_url,
                i.color,
                i.status AS item_status,
                c.category_name,
                c.is_sensitive,
                l.location_name,
                l.building
            FROM matches m
            JOIN items i ON {join_condition}
            JOIN categories c ON i.category_id = c.category_id
            JOIN locations l ON i.location_id = l.location_id
            WHERE {where_column} = %s
              AND i.status IN ('open', 'matched')
            ORDER BY m.match_score DESC, m.created_at DESC
            """,
            (item_id,),
        )
        rows = cursor.fetchall()

        results = []
        for row in rows:
            is_sensitive = bool(row["is_sensitive"])
            title = row["category_name"] if (is_sensitive and not is_privileged) else row["title"]
            image_url = None if (is_sensitive and not is_privileged) else row["image_url"]

            results.append(
                {
                    "match_id": row["match_id"],
                    "match_score": float(row["match_score"]),
                    "status": row["match_status"],
                    "item": {
                        "item_id": row["item_id"],
                        "title": title,
                        "color": row["color"],
                        "category_name": row["category_name"],
                        "location_name": row["location_name"],
                        "building": row["building"],
                        "event_date": row["event_date"],
                        "image_url": image_url,
                        "is_sensitive": is_sensitive,
                        "status": row["item_status"],
                    },
                }
            )

        return results

    finally:
        cursor.close()
        connection.close()


class ItemCreate(BaseModel):
    user_id: Optional[int] = None
    category_id: int
    location_id: int

    title: str = Field(
        min_length=1, max_length=150
    )

    description: str
    item_type: Literal["lost", "found"]
    color: Optional[Color] = None

    brand: Optional[str] = Field(
        default=None, max_length=100
    )

    event_date: date

    image_url: Optional[str] = Field(
        default=None, max_length=500
    )
class ItemStorageUpdate(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    storage_location: str = Field(
        min_length=1,
        max_length=150
    )


@app.post("/items", status_code=201)
def create_item(
    item: ItemCreate,
    current_user: dict = Depends(
        require_roles("student", "staff", "officer", "admin")
    )
):
    user_id = current_user["user_id"]
    if not item.description or not item.description.strip():
        raise HTTPException(
            status_code=422,
            detail="Description cannot be empty"
        )

    if item.event_date > date.today():
        raise HTTPException(
            status_code=422,
            detail="Event date cannot be in the future"
        )
    if item.image_url is not None:
        prefix = "/items/images/"

        if not item.image_url.startswith(prefix):
            raise HTTPException(
                status_code=400,
                detail="Invalid image URL"
            )

        filename = item.image_url[len(prefix):]

        if (
            not filename.startswith(f"{user_id}_")
            or "/" in filename
            or "\\" in filename
            or Path(filename).suffix not in ALLOWED_IMAGE_FORMATS.values()
        ):
            raise HTTPException(
                status_code=403,
                detail="Invalid image ownership"
            )

        if not (UPLOAD_DIR / filename).is_file():
            raise HTTPException(
                status_code=400,
                detail="Uploaded image not found"
            )

    if item.user_id is not None and item.user_id != user_id:
        raise HTTPException(
            status_code=403,
            detail="Cannot create an item for another user"
        )

    connection = get_db_connection()
    cursor = connection.cursor(dictionary=True)

    try:
        cursor.execute(
            """
            SELECT category_name, retention_days, is_sensitive
            FROM categories
            WHERE category_id = %s
            """,
            (item.category_id,)
        )

        category = cursor.fetchone()

        if category is None:
            raise HTTPException(
                status_code=404,
                detail="Category not found"
            )

        cursor.execute(
            """
            SELECT location_id, building
            FROM locations
            WHERE location_id = %s
            """,
            (item.location_id,)
        )

        location = cursor.fetchone()

        if location is None:
            raise HTTPException(
                status_code=404,
                detail="Location not found"
            )

        qr_code = None
        retention_until = None

        if item.item_type == "found":
            qr_code = str(uuid4())

            retention_until = item.event_date + timedelta(
                days=category["retention_days"]
            )

        cursor.execute("""
            INSERT INTO items
            (
                user_id, category_id, location_id,
                title, description, item_type,
                color, brand, event_date,
                image_url, qr_code, retention_until
            )
            VALUES (
                %s, %s, %s, %s, %s, %s,
                %s, %s, %s, %s, %s, %s
            )
        """, (
            user_id,
            item.category_id,
            item.location_id,
            item.title,
            item.description,
            item.item_type,
            item.color,
            item.brand,
            item.event_date,
            item.image_url,
            qr_code,
            retention_until
        ))

        new_item_id = cursor.lastrowid
        new_item_row = {
            "item_id": new_item_id,
            "user_id": user_id,
            "category_id": item.category_id,
            "location_id": item.location_id,
            "title": item.title,
            "description": item.description,
            "item_type": item.item_type,
            "color": item.color,
            "brand": item.brand,
            "building": location["building"],
            "event_date": item.event_date,
            "status": "open",
        }
        matches_found = _run_matching_for_new_item(cursor, new_item_row, category)

        connection.commit()

        return {
            "message": "Item created successfully",
            "item_id": new_item_id,
            "matches_found": matches_found
        }

    except Exception:
        connection.rollback()
        raise

    finally:
        cursor.close()
        connection.close()


# Authentication models

class UserRegister(BaseModel):
    full_name: str = Field(
        min_length=2, max_length=100
    )

    email: EmailStr

    password: str = Field(
        min_length=8, max_length=128
    )

    role: Literal["student", "staff"] = "student"


class UserLogin(BaseModel):
    email: EmailStr

    password: str = Field(
        min_length=1, max_length=128
    )


# User registration

@app.post("/auth/register", status_code=201)
def register(user: UserRegister):

    full_name = user.full_name.strip()

    if len(full_name) < 2:
        raise HTTPException(
            status_code=422,
            detail="Full name must contain at least two characters"
        )
    email = str(user.email).strip().lower()
    allowed_domains = {"istinye.edu.tr", "stu.istinye.edu.tr"}

    if email.rsplit("@", 1)[-1] not in allowed_domains:
        raise HTTPException(
            status_code=422,
            detail="Only Istinye University email addresses are allowed"
        )

    password_hash = hash_password(user.password)

    connection = get_db_connection()
    cursor = connection.cursor(dictionary=True)

    try:
        cursor.execute("""
            INSERT INTO users
            (
                full_name,
                email,
                password_hash,
                role,
                is_active
            )
            VALUES (%s, %s, %s, %s, TRUE)
        """, (
            full_name,
            email,
            password_hash,
            user.role
        ))

        connection.commit()

        return {
            "message": "User registered successfully",
            "user_id": cursor.lastrowid,
            "role": user.role
        }

    except IntegrityError as exc:
        connection.rollback()

        if exc.errno == 1062:
            raise HTTPException(
                status_code=409,
                detail="Email already registered"
            )

        raise

    except Exception:
        connection.rollback()
        raise

    finally:
        cursor.close()
        connection.close()


# User login

@app.post("/auth/login")
def login(user: UserLogin):
    connection = get_db_connection()
    cursor = connection.cursor(dictionary=True)

    try:
        cursor.execute("""
            SELECT
                user_id,
                full_name,
                email,
                password_hash,
                role,
                                is_active
            FROM users
            WHERE email = %s
        """, (
            str(user.email).lower(),
        ))

        db_user = cursor.fetchone()

        if db_user is None or not db_user["is_active"]:
            raise HTTPException(
                status_code=401,
                detail="Invalid email or password"
            )

        if not verify_password(
            user.password,
            db_user["password_hash"]
        ):
            raise HTTPException(
                status_code=401,
                detail="Invalid email or password"
            )

        access_token = create_access_token(
            db_user["user_id"]
        )

        return {
            "access_token": access_token,
            "token_type": "bearer",
            "user": {
                "user_id": db_user["user_id"],
                "full_name": db_user["full_name"],
                "email": db_user["email"],
                "role": db_user["role"]
            }
        }

    finally:
        cursor.close()
        connection.close()


# Current authenticated user

@app.get("/auth/me")
def get_me(
    current_user: dict = Depends(get_current_user)
):
    return current_user


# Officer access control

@app.get("/officer/access")
def officer_access(
    current_user: dict = Depends(
        require_roles("officer", "admin")
    )
):
    return {
        "message": "Officer access granted",
        "user_id": current_user["user_id"],
        "role": current_user["role"]
    }


# Administrator access control

@app.get("/admin/access")
def admin_access(
    current_user: dict = Depends(
        require_roles("admin")
    )
):
    return {
        "message": "Administrator access granted",
        "user_id": current_user["user_id"],
        "role": current_user["role"]
    }


class ClaimCreate(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    item_id: int = Field(gt=0)
    proof_description: str = Field(
        min_length=10,
        max_length=2000
    )


class ClaimVerify(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    status: Literal["approved", "rejected"]
    verification_note: str = Field(
        min_length=1,
        max_length=2000
    )

@app.post("/claims", status_code=201)
def create_claim(
    claim: ClaimCreate,
        current_user: dict = Depends(get_current_user)
):
    connection = get_db_connection()
    cursor = connection.cursor(dictionary=True)

    try:
        cursor.execute("""
            SELECT item_id, user_id, item_type, status
            FROM items
            WHERE item_id = %s
            FOR UPDATE
        """, (claim.item_id,))

        item = cursor.fetchone()

        if item is None:
            raise HTTPException(
                status_code=404,
                detail="Item not found"
            )

        if item["item_type"] != "found":
            raise HTTPException(
                status_code=400,
                detail="Claims can only be created for found items"
            )

        item_context = ItemContext(item["status"])

        if not item_context.can_create_claim():
            raise HTTPException(
                status_code=400,
                detail="Item is not available for claiming"
            )

        if item["user_id"] == current_user["user_id"]:
            raise HTTPException(
                status_code=400,
                detail="You cannot claim your own report"
            )

        cursor.execute("""
            SELECT claim_id
            FROM claims
            WHERE item_id = %s
            AND claimant_id = %s
            AND status IN ('pending', 'approved')
        """, (
            claim.item_id,
            current_user["user_id"]
        ))

        if cursor.fetchone():
            raise HTTPException(
                status_code=409,
                detail="Claim already exists"
            )

        cursor.execute("""
            INSERT INTO claims
            (item_id, claimant_id, proof_description, status)
            VALUES (%s, %s, %s, 'pending')
        """, (
            claim.item_id,
            current_user["user_id"],
            claim.proof_description
        ))

        connection.commit()

        return {
            "message": "Claim created successfully",
            "claim_id": cursor.lastrowid,
            "status": "pending"
        }

    except Exception:
        connection.rollback()
        raise

    finally:
        cursor.close()
        connection.close()


@app.get("/claims/me")
def get_my_claims(
    current_user: dict = Depends(get_current_user)
):
    connection = get_db_connection()
    cursor = connection.cursor(dictionary=True)

    try:
        cursor.execute("""
            SELECT
                c.claim_id,
                c.item_id,
                c.claimant_id,
                c.proof_description,
                c.status,
                c.verification_note,
                c.verified_at,
                c.created_at,
                                CASE
                    WHEN cat.is_sensitive = TRUE
                    THEN cat.category_name
                    ELSE i.title
                END AS item_title
            FROM claims c
            JOIN items i ON c.item_id = i.item_id
            JOIN categories cat
                ON i.category_id = cat.category_id
            WHERE c.claimant_id = %s
            ORDER BY c.created_at DESC
        """, (current_user["user_id"],))

        return cursor.fetchall()

    finally:
        cursor.close()
        connection.close()


@app.get("/claims")
def get_all_claims(
    current_user: dict = Depends(
        require_roles("officer", "admin")
    )
):
    connection = get_db_connection()
    cursor = connection.cursor(dictionary=True)

    try:
        cursor.execute("""
            SELECT
                c.claim_id,
                c.item_id,
                c.claimant_id,
                u.full_name AS claimant_name,
                i.title AS item_title,
                c.proof_description,
                c.status,
                c.verified_by,
                c.verification_note,
                c.verified_at,
                c.created_at
            FROM claims c
            JOIN users u
                ON c.claimant_id = u.user_id
            JOIN items i
                ON c.item_id = i.item_id
            ORDER BY c.created_at DESC
        """)

        return cursor.fetchall()

    finally:
        cursor.close()
        connection.close()


@app.patch("/claims/{claim_id}/verify")
def verify_claim(
    claim_id: int,
    claim: ClaimVerify,
    current_user: dict = Depends(
        require_roles("officer", "admin")
    )
):
    connection = get_db_connection()
    cursor = connection.cursor(dictionary=True)

    try:
        cursor.execute("""
            SELECT item_id
            FROM claims
            WHERE claim_id = %s
        """, (claim_id,))

        claim_reference = cursor.fetchone()

        if claim_reference is None:
            raise HTTPException(
                status_code=404,
                detail="Claim not found"
            )

        item_id = claim_reference["item_id"]

        cursor.execute("""
            SELECT i.item_id, i.title, i.status, c.category_name, c.is_sensitive
            FROM items i
            JOIN categories c ON i.category_id = c.category_id
            WHERE i.item_id = %s
            FOR UPDATE
        """, (item_id,))

        item = cursor.fetchone()

        if item is None:
            raise HTTPException(
                status_code=404,
                detail="Item not found"
            )
        cursor.execute("""
            SELECT claim_id, status, claimant_id
            FROM claims
            WHERE claim_id = %s
            FOR UPDATE
        """, (claim_id,))

        existing_claim = cursor.fetchone()

        if existing_claim is None:
            raise HTTPException(
                status_code=404,
                detail="Claim not found"
            )

        if existing_claim["claimant_id"] == current_user["user_id"]:
            raise HTTPException(
                status_code=403,
                detail="You cannot review your own claim"
            )

        if existing_claim["status"] != "pending":
            raise HTTPException(
                status_code=409,
                detail="Claim has already been reviewed"
            )

        if claim.status == "approved":
            item_context = ItemContext(item["status"])

            try:
                new_status = item_context.approve_claim()
            except InvalidStateTransition as exc:
                raise HTTPException(
                    status_code=409,
                    detail=str(exc)
                )

            cursor.execute("""
                SELECT claim_id
                FROM claims
                WHERE item_id = %s
                AND status = 'approved'
                FOR UPDATE
            """, (item_id,))

            if cursor.fetchone():
                raise HTTPException(
                    status_code=409,
                    detail="Another claim is already approved"
                )

        cursor.execute("""
            UPDATE claims
            SET status = %s,
                verified_by = %s,
                verification_note = %s,
                verified_at = NOW()
            WHERE claim_id = %s
        """, (
            claim.status,
            current_user["user_id"],
            claim.verification_note,
            claim_id
        ))

        other_rejected_claimants = []

        if claim.status == "approved":
            cursor.execute("""
                UPDATE items
                SET status = %s
                WHERE item_id = %s
            """, (new_status, item_id))

            cursor.execute("""
                SELECT claimant_id
                FROM claims
                WHERE item_id = %s
                AND claim_id != %s
                AND status = 'pending'
            """, (item_id, claim_id))
            other_rejected_claimants = [
                row["claimant_id"] for row in cursor.fetchall()
            ]

            cursor.execute("""
                UPDATE claims
                SET status = 'rejected',
                    verified_by = %s,
                    verification_note =
                        'Another claim was approved',
                    verified_at = NOW()
                WHERE item_id = %s
                AND claim_id != %s
                AND status = 'pending'
            """, (
                current_user["user_id"],
                item_id,
                claim_id
            ))

        event_type = (
            "CLAIM_APPROVED" if claim.status == "approved" else "CLAIM_REJECTED"
        )
        notification_publisher.notify(
            DomainEvent(
                event_type=event_type,
                recipient_user_id=existing_claim["claimant_id"],
                payload={
                    "claim_id": claim_id,
                    "item_id": item_id,
                    "item_title": item["title"],
                    "category_name": item["category_name"],
                    "is_sensitive": bool(item["is_sensitive"]),
                    "verification_note": claim.verification_note,
                },
            ),
            cursor=cursor,
        )

        for rejected_user_id in other_rejected_claimants:
            notification_publisher.notify(
                DomainEvent(
                    event_type="CLAIM_REJECTED",
                    recipient_user_id=rejected_user_id,
                    payload={
                        "item_id": item_id,
                        "item_title": item["title"],
                        "category_name": item["category_name"],
                        "is_sensitive": bool(item["is_sensitive"]),
                        "verification_note": "Another claim was approved",
                    },
                ),
                cursor=cursor,
            )

        connection.commit()

        return {
            "message": "Claim reviewed successfully",
            "claim_id": claim_id,
            "status": claim.status
        }

    except Exception:
        connection.rollback()
        raise

    finally:
        cursor.close()
        connection.close()


@app.get("/claims/{claim_id}")
def get_claim(
    claim_id: int,
    current_user: dict = Depends(get_current_user)
):
    connection = get_db_connection()
    cursor = connection.cursor(dictionary=True)

    try:
        cursor.execute("""
            SELECT
                claim_id,
                item_id,
                claimant_id,
                proof_description,
                status,
                verified_by,
                verification_note,
                verified_at,
                created_at
            FROM claims
            WHERE claim_id = %s
        """, (claim_id,))

        claim = cursor.fetchone()

        if claim is None:
            raise HTTPException(
                status_code=404,
                detail="Claim not found"
            )

        if (
            claim["claimant_id"] != current_user["user_id"]
            and current_user["role"] not in ["officer", "admin"]
        ):
            raise HTTPException(
                status_code=403,
                detail="Access denied"
            )

        return claim

    finally:
        cursor.close()
        connection.close()
@app.patch("/items/{item_id}/storage")
def update_item_storage(
    item_id: int,
    storage: ItemStorageUpdate,
    current_user: dict = Depends(
        require_roles("officer", "admin")
    )
):
    connection = get_db_connection()
    cursor = connection.cursor(dictionary=True)

    try:
        cursor.execute("""
            SELECT item_id, item_type
            FROM items
            WHERE item_id = %s
            FOR UPDATE
        """, (item_id,))

        item = cursor.fetchone()

        if not item:
            raise HTTPException(
                status_code=404,
                detail="Item not found"
            )

        if item["item_type"] != "found":
            raise HTTPException(
                status_code=400,
                detail="Storage location can only be assigned to found items"
            )

        cursor.execute("""
            UPDATE items
            SET storage_location = %s
            WHERE item_id = %s
        """, (storage.storage_location, item_id))

        connection.commit()

        return {
            "storage_location": storage.storage_location
        }

    except Exception:
        connection.rollback()
        raise

    finally:
        cursor.close()
        connection.close()
@app.post("/items/upload-image", status_code=201)
def upload_item_image(
    file: UploadFile = File(...),
    current_user: dict = Depends(get_current_user)
):
    try:
        content = file.file.read(MAX_IMAGE_SIZE + 1)

        if not content:
            raise HTTPException(
                status_code=400,
                detail="Empty image file"
            )

        if len(content) > MAX_IMAGE_SIZE:
            raise HTTPException(
                status_code=413,
                detail="Image size must not exceed 5 MB"
            )

        try:
            with Image.open(BytesIO(content)) as image:
                image_format = image.format
                if image_format == "MPO":
                        image_format = "JPEG"

                if image_format not in ALLOWED_IMAGE_FORMATS:
                    raise HTTPException(
                        status_code=415,
                        detail="Only JPEG, PNG and WEBP images are allowed"
                    )

                if image.width * image.height > 50000000:
                    raise HTTPException(
                        status_code=400,
                        detail="Image dimensions are too large"
                    )

                image.verify()

            with Image.open(BytesIO(content)) as image:
                image = ImageOps.exif_transpose(image)

                if image_format == "JPEG":
                    image = image.convert("RGB")
                else:
                    image = image.convert("RGBA")

                image.info.clear()

                clean_buffer = BytesIO()
                image.save(clean_buffer, format=image_format)
                content = clean_buffer.getvalue()
                if len(content) > MAX_IMAGE_SIZE:
                    raise HTTPException(
                        status_code=413,
                        detail="Processed image size must not exceed 5 MB"
                    )

        except (
            UnidentifiedImageError,
            OSError,
            ValueError,
            Image.DecompressionBombError
        ):
            raise HTTPException(
                status_code=400,
                detail="Invalid image file"
            )

        extension = ALLOWED_IMAGE_FORMATS[image_format]

        filename = (
            f"{current_user['user_id']}_"
            f"{uuid4().hex}{extension}"
        )

        file_path = UPLOAD_DIR / filename
        file_path.write_bytes(content)

        return {
            "message": "Image uploaded successfully",
            "image_url": f"/items/images/{filename}"
        }

    finally:
        file.file.close()

@app.get("/items/images/{filename}")
def get_item_image(
    filename: str,
    current_user: dict | None = Depends(get_optional_current_user)
):
    if (
        "/" in filename
        or "\\" in filename
        or Path(filename).suffix not in ALLOWED_IMAGE_FORMATS.values()
    ):
        raise HTTPException(
            status_code=404,
            detail="Image not found"
        )

    file_path = UPLOAD_DIR / filename

    if not file_path.is_file():
        raise HTTPException(
            status_code=404,
            detail="Image not found"
        )

    connection = get_db_connection()
    cursor = connection.cursor(dictionary=True)

    try:
        cursor.execute("""
            SELECT c.is_sensitive
            FROM items i
            JOIN categories c
                ON i.category_id = c.category_id
            WHERE i.image_url = %s
        """, (f"/items/images/{filename}",))

        items = cursor.fetchall()

        if not items:
            raise HTTPException(
                status_code=404,
                detail="Image not found"
            )

        if any(item["is_sensitive"] for item in items):
            if (
                current_user is None
                or current_user["role"] not in ("officer", "admin")
            ):
                raise HTTPException(
                    status_code=403,
                    detail="Access denied"
                )

        return FileResponse(
            file_path,
            headers={
                "Cache-Control": "private, no-store",
                "X-Content-Type-Options": "nosniff"
            }
        )

    finally:
        cursor.close()
        connection.close()

class HandoverCreate(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    qr_code: str = Field(min_length=1, max_length=255)
    handover_note: Optional[str] = Field(
        default=None,
        max_length=2000
    )

@app.post("/claims/{claim_id}/handover", status_code=201)
def create_handover(
    claim_id: int,
    handover: HandoverCreate,
    current_user: dict = Depends(
        require_roles("officer", "admin")
    )
):
    connection = get_db_connection()
    cursor = connection.cursor(dictionary=True)

    try:
        cursor.execute("""
            SELECT item_id
            FROM claims
            WHERE claim_id = %s
        """, (claim_id,))

        claim_reference = cursor.fetchone()

        if claim_reference is None:
            raise HTTPException(
                status_code=404,
                detail="Claim not found"
            )

        item_id = claim_reference["item_id"]

        cursor.execute("""
            SELECT item_id, item_type, status, qr_code
            FROM items
            WHERE item_id = %s
            FOR UPDATE
        """, (item_id,))

        item = cursor.fetchone()

        if item is None:
            raise HTTPException(
                status_code=404,
                detail="Item not found"
            )

        cursor.execute("""
            SELECT claim_id, status, claimant_id
            FROM claims
            WHERE claim_id = %s
            FOR UPDATE
        """, (claim_id,))

        claim = cursor.fetchone()

        if claim is None:
            raise HTTPException(
                status_code=404,
                detail="Claim not found"
            )

        if claim["status"] != "approved":
            raise HTTPException(
                status_code=409,
                detail="Claim must be approved before handover"
            )

        if claim["claimant_id"] == current_user["user_id"]:
            raise HTTPException(
                status_code=403,
                detail="You cannot process your own handover"
            )

        item_context = ItemContext(item["status"])

        try:
            new_status = item_context.handover()
        except InvalidStateTransition as exc:
            raise HTTPException(
                status_code=409,
                detail=str(exc)
            )

        if item["item_type"] != "found":
            raise HTTPException(
                status_code=409,
                detail="Item is not available for handover"
            )

        if (
            not item["qr_code"]
            or item["qr_code"] != handover.qr_code
        ):
            raise HTTPException(
                status_code=400,
                detail="QR does not match"
            )

        cursor.execute("""
            SELECT handover_id
            FROM handovers
            WHERE claim_id = %s
            FOR UPDATE
        """, (claim_id,))

        if cursor.fetchone():
            raise HTTPException(
                status_code=409,
                detail="Handover already exists"
            )

        cursor.execute("""
            INSERT INTO handovers
                (claim_id, officer_id, handover_note)
            VALUES (%s, %s, %s)
        """, (
            claim_id,
            current_user["user_id"],
            handover.handover_note
        ))

        handover_id = cursor.lastrowid

        cursor.execute("""
            UPDATE items
            SET status = %s
            WHERE item_id = %s
        """, (new_status, item_id))

        cursor.execute("""
            SELECT handover_id, handover_date
            FROM handovers
            WHERE handover_id = %s
        """, (handover_id,))

        result = cursor.fetchone()

        connection.commit()

        return result

    except IntegrityError as exc:
        connection.rollback()

        if exc.errno == 1062:
            raise HTTPException(
                status_code=409,
                detail="Handover already exists"
            )

        raise

    except Exception:
        connection.rollback()
        raise

    finally:
        cursor.close()
        connection.close()


# Notification endpoints (Issue #17)

@app.get("/notifications/me")
def get_my_notifications(
    current_user: dict = Depends(get_current_user),
):
    connection = get_db_connection()
    cursor = connection.cursor(dictionary=True)

    try:
        cursor.execute(
            """
            SELECT notification_id, title, message, is_read, created_at
            FROM notifications
            WHERE user_id = %s
            ORDER BY created_at DESC, notification_id DESC
            """,
            (current_user["user_id"],),
        )
        rows = cursor.fetchall()
        for row in rows:
            row["is_read"] = bool(row["is_read"])
        return rows

    finally:
        cursor.close()
        connection.close()


@app.patch("/notifications/read-all")
def mark_all_notifications_read(
    current_user: dict = Depends(get_current_user),
):
    connection = get_db_connection()
    cursor = connection.cursor(dictionary=True)

    try:
        cursor.execute(
            """
            UPDATE notifications
            SET is_read = TRUE
            WHERE user_id = %s AND is_read = FALSE
            """,
            (current_user["user_id"],),
        )
        updated_count = cursor.rowcount
        connection.commit()

        return {
            "message": "All notifications marked as read",
            "updated_count": updated_count,
        }

    except Exception:
        connection.rollback()
        raise

    finally:
        cursor.close()
        connection.close()


@app.patch("/notifications/{notification_id}/read")
def mark_notification_read(
    notification_id: int,
    current_user: dict = Depends(get_current_user),
):
    connection = get_db_connection()
    cursor = connection.cursor(dictionary=True)

    try:
        cursor.execute(
            "SELECT notification_id, user_id FROM notifications WHERE notification_id = %s",
            (notification_id,),
        )
        notification = cursor.fetchone()

        if notification is None:
            raise HTTPException(status_code=404, detail="Notification not found")

        if notification["user_id"] != current_user["user_id"]:
            raise HTTPException(status_code=403, detail="Access denied")

        cursor.execute(
            "UPDATE notifications SET is_read = TRUE WHERE notification_id = %s",
            (notification_id,),
        )
        connection.commit()

        return {
            "message": "Notification marked as read",
            "notification_id": notification_id,
            "is_read": True,
        }

    except Exception:
        connection.rollback()
        raise

    finally:
        cursor.close()
        connection.close()


class ItemDispose(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    disposal_outcome: Literal["donated", "destroyed", "handed_to_authority"]

class CategoryCreate(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    category_name: str = Field(min_length=2, max_length=100)
    retention_days: int = Field(ge=1, le=3650)
    is_sensitive: bool = False


class CategoryUpdate(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    category_name: Optional[str] = Field(default=None, min_length=2, max_length=100)
    retention_days: Optional[int] = Field(default=None, ge=1, le=3650)
    is_sensitive: Optional[bool] = None


class LocationCreate(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    location_name: str = Field(min_length=2, max_length=100)
    building: Optional[str] = Field(default=None, max_length=100)


class UserAdminUpdate(BaseModel):
    role: Optional[Literal["student", "staff", "officer", "admin"]] = None
    is_active: Optional[bool] = None


@app.get("/retention/due")
def get_retention_due(
    days: int = 0,
    current_user: dict = Depends(require_roles("officer", "admin")),
):
    if days < 0:
        raise HTTPException(status_code=400, detail="days must be 0 or greater")

    connection = get_db_connection()
    cursor = connection.cursor(dictionary=True)

    try:
        cursor.execute(
            """
            SELECT
                i.item_id,
                i.title,
                i.status,
                i.event_date,
                i.retention_until,
                i.storage_location,
                c.category_name,
                c.is_sensitive,
                l.location_name,
                l.building
            FROM items i
            JOIN categories c ON i.category_id = c.category_id
            JOIN locations l ON i.location_id = l.location_id
            WHERE i.item_type = 'found'
              AND i.status IN ('open', 'matched')
              AND i.retention_until IS NOT NULL
              AND i.retention_until <= DATE_ADD(CURDATE(), INTERVAL %s DAY)
            ORDER BY i.retention_until ASC
            """,
            (days,),
        )
        rows = cursor.fetchall()
        for row in rows:
            row["is_sensitive"] = bool(row["is_sensitive"])
        return rows

    finally:
        cursor.close()
        connection.close()


@app.patch("/items/{item_id}/dispose")
def dispose_item(
    item_id: int,
    payload: ItemDispose,
    current_user: dict = Depends(require_roles("officer", "admin")),
):
    connection = get_db_connection()
    cursor = connection.cursor(dictionary=True)

    try:
        cursor.execute(
            """
            SELECT
                i.item_id,
                i.item_type,
                i.status,
                i.retention_until,
                c.is_sensitive
            FROM items i
            JOIN categories c ON i.category_id = c.category_id
            WHERE i.item_id = %s
            FOR UPDATE
            """,
            (item_id,),
        )
        item = cursor.fetchone()

        if item is None:
            raise HTTPException(status_code=404, detail="Item not found")

        if item["item_type"] != "found":
            raise HTTPException(
                status_code=400,
                detail="Only found items can be disposed",
            )

        if item["retention_until"] is None or item["retention_until"] > date.today():
            raise HTTPException(
                status_code=409,
                detail="Retention period has not expired yet",
            )

        if bool(item["is_sensitive"]) and payload.disposal_outcome != "handed_to_authority":
            raise HTTPException(
                status_code=400,
                detail="Sensitive items must be handed_to_authority",
            )

        cursor.execute(
            """
            SELECT claim_id
            FROM claims
            WHERE item_id = %s
              AND status IN ('pending', 'approved')
            """,
            (item_id,),
        )
        if cursor.fetchone():
            raise HTTPException(
                status_code=409,
                detail="Item has active claims and cannot be disposed",
            )

        item_context = ItemContext(item["status"])
        try:
            new_status = item_context.close()
        except InvalidStateTransition as exc:
            raise HTTPException(status_code=409, detail=str(exc))

        cursor.execute(
            """
            UPDATE items
            SET status = %s,
                disposal_outcome = %s
            WHERE item_id = %s
            """,
            (new_status, payload.disposal_outcome, item_id),
        )
        connection.commit()

        return {
            "message": "Item disposed successfully",
            "item_id": item_id,
            "status": new_status,
            "disposal_outcome": payload.disposal_outcome,
        }

    except Exception:
        connection.rollback()
        raise

    finally:
        cursor.close()
        connection.close()

@app.get("/dashboard/stats")
def get_dashboard_stats(
    current_user: dict = Depends(require_roles("officer", "admin")),
):
    connection = get_db_connection()
    cursor = connection.cursor(dictionary=True)

    try:
        cursor.execute(
            """
            SELECT
                COUNT(*) AS total_items,
                SUM(CASE WHEN item_type = 'lost' THEN 1 ELSE 0 END) AS lost_items,
                SUM(CASE WHEN item_type = 'found' THEN 1 ELSE 0 END) AS found_items,
                SUM(CASE WHEN status = 'open' THEN 1 ELSE 0 END) AS open_items,
                SUM(CASE WHEN status = 'matched' THEN 1 ELSE 0 END) AS matched_items,
                SUM(CASE WHEN status = 'claimed' THEN 1 ELSE 0 END) AS claimed_items,
                SUM(CASE WHEN status = 'returned' THEN 1 ELSE 0 END) AS returned_items,
                SUM(CASE WHEN status = 'closed' THEN 1 ELSE 0 END) AS closed_items,
                SUM(
                    CASE
                        WHEN item_type = 'found'
                         AND status IN ('open', 'matched')
                         AND retention_until IS NOT NULL
                         AND retention_until <= CURDATE()
                        THEN 1 ELSE 0
                    END
                ) AS retention_due_count
            FROM items
            """
        )
        item_stats = cursor.fetchone() or {}

        cursor.execute(
            "SELECT COUNT(*) AS pending_claims FROM claims WHERE status = 'pending'"
        )
        claim_stats = cursor.fetchone() or {}

        cursor.execute(
            """
            SELECT
                COUNT(*) AS total_handovers,
                SUM(
                    CASE
                        WHEN h.handover_date >= DATE_SUB(NOW(), INTERVAL 7 DAY)
                        THEN 1 ELSE 0
                    END
                ) AS handed_over_this_week,
                AVG(DATEDIFF(h.handover_date, i.created_at)) AS avg_return_days
            FROM handovers h
            JOIN claims c ON h.claim_id = c.claim_id
            JOIN items i ON c.item_id = i.item_id
            """
        )
        handover_stats = cursor.fetchone() or {}

        avg_days = handover_stats.get("avg_return_days")

        return {
            "total_items": int(item_stats.get("total_items") or 0),
            "lost_items": int(item_stats.get("lost_items") or 0),
            "found_items": int(item_stats.get("found_items") or 0),
            "by_status": {
                "open": int(item_stats.get("open_items") or 0),
                "matched": int(item_stats.get("matched_items") or 0),
                "claimed": int(item_stats.get("claimed_items") or 0),
                "returned": int(item_stats.get("returned_items") or 0),
                "closed": int(item_stats.get("closed_items") or 0),
            },
            "pending_claims": int(claim_stats.get("pending_claims") or 0),
            "retention_due_count": int(item_stats.get("retention_due_count") or 0),
            "handed_over_this_week": int(handover_stats.get("handed_over_this_week") or 0),
            "avg_return_days": round(float(avg_days), 2) if avg_days is not None else None,
        }

    finally:
        cursor.close()
        connection.close()


@app.post("/categories", status_code=201)
def create_category(
    payload: CategoryCreate,
    current_user: dict = Depends(require_roles("admin")),
):
    connection = get_db_connection()
    cursor = connection.cursor(dictionary=True)

    try:
        cursor.execute(
            """
            INSERT INTO categories (category_name, retention_days, is_sensitive)
            VALUES (%s, %s, %s)
            """,
            (payload.category_name, payload.retention_days, payload.is_sensitive),
        )
        connection.commit()

        return {
            "message": "Category created successfully",
            "category_id": cursor.lastrowid,
            "category_name": payload.category_name,
            "retention_days": payload.retention_days,
            "is_sensitive": payload.is_sensitive,
        }

    except IntegrityError as exc:
        connection.rollback()
        if exc.errno == 1062:
            raise HTTPException(status_code=409, detail="Category already exists")
        raise

    except Exception:
        connection.rollback()
        raise

    finally:
        cursor.close()
        connection.close()


@app.patch("/categories/{category_id}")
def update_category(
    category_id: int,
    payload: CategoryUpdate,
    current_user: dict = Depends(require_roles("admin")),
):
    updates = []
    params = []

    if payload.category_name is not None:
        updates.append("category_name = %s")
        params.append(payload.category_name)
    if payload.retention_days is not None:
        updates.append("retention_days = %s")
        params.append(payload.retention_days)
    if payload.is_sensitive is not None:
        updates.append("is_sensitive = %s")
        params.append(payload.is_sensitive)

    if not updates:
        raise HTTPException(status_code=400, detail="No fields provided for update")

    connection = get_db_connection()
    cursor = connection.cursor(dictionary=True)

    try:
        cursor.execute(
            "SELECT category_id FROM categories WHERE category_id = %s",
            (category_id,),
        )
        if cursor.fetchone() is None:
            raise HTTPException(status_code=404, detail="Category not found")

        params.append(category_id)
        cursor.execute(
            f"UPDATE categories SET {', '.join(updates)} WHERE category_id = %s",
            tuple(params),
        )
        connection.commit()

        cursor.execute(
            "SELECT * FROM categories WHERE category_id = %s",
            (category_id,),
        )
        updated = cursor.fetchone()
        if updated:
            updated["is_sensitive"] = bool(updated["is_sensitive"])
        return updated

    except IntegrityError as exc:
        connection.rollback()
        if exc.errno == 1062:
            raise HTTPException(status_code=409, detail="Category name already exists")
        raise

    except Exception:
        connection.rollback()
        raise

    finally:
        cursor.close()
        connection.close()


@app.post("/locations", status_code=201)
def create_location(
    payload: LocationCreate,
    current_user: dict = Depends(require_roles("admin")),
):
    building = payload.building.strip() if payload.building and payload.building.strip() else "Unknown"

    connection = get_db_connection()
    cursor = connection.cursor(dictionary=True)

    try:
        cursor.execute(
            """
            INSERT INTO locations (location_name, building)
            VALUES (%s, %s)
            """,
            (payload.location_name, building),
        )
        connection.commit()

        return {
            "message": "Location created successfully",
            "location_id": cursor.lastrowid,
            "location_name": payload.location_name,
            "building": building,
        }

    except IntegrityError as exc:
        connection.rollback()
        if exc.errno == 1062:
            raise HTTPException(status_code=409, detail="Location already exists")
        raise

    except Exception:
        connection.rollback()
        raise

    finally:
        cursor.close()
        connection.close()


@app.get("/users")
def get_users(
    current_user: dict = Depends(require_roles("admin")),
):
    connection = get_db_connection()
    cursor = connection.cursor(dictionary=True)

    try:
        cursor.execute(
            """
            SELECT user_id, full_name, email, role, is_active, created_at
            FROM users
            ORDER BY user_id ASC
            """
        )
        rows = cursor.fetchall()
        for row in rows:
            row["is_active"] = bool(row["is_active"])
        return rows

    finally:
        cursor.close()
        connection.close()


@app.patch("/users/{user_id}")
def update_user(
    user_id: int,
    payload: UserAdminUpdate,
    current_user: dict = Depends(require_roles("admin")),
):
    if payload.role is None and payload.is_active is None:
        raise HTTPException(status_code=400, detail="No fields provided for update")

    if user_id == current_user["user_id"]:
        if payload.is_active is False or (payload.role is not None and payload.role != "admin"):
            raise HTTPException(
                status_code=400,
                detail="Admins cannot demote or deactivate themselves",
            )

    updates = []
    params = []
    if payload.role is not None:
        updates.append("role = %s")
        params.append(payload.role)
    if payload.is_active is not None:
        updates.append("is_active = %s")
        params.append(payload.is_active)

    connection = get_db_connection()
    cursor = connection.cursor(dictionary=True)

    try:
        cursor.execute(
            "SELECT user_id FROM users WHERE user_id = %s",
            (user_id,),
        )
        if cursor.fetchone() is None:
            raise HTTPException(status_code=404, detail="User not found")

        params.append(user_id)
        cursor.execute(
            f"UPDATE users SET {', '.join(updates)} WHERE user_id = %s",
            tuple(params),
        )
        connection.commit()

        cursor.execute(
            "SELECT user_id, full_name, email, role, is_active FROM users WHERE user_id = %s",
            (user_id,),
        )
        updated = cursor.fetchone()
        if updated:
            updated["is_active"] = bool(updated["is_active"])
        return updated

    except Exception:
        connection.rollback()
        raise

    finally:
        cursor.close()
        connection.close()
