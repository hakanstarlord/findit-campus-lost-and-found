
"""FindIt backend application."""

from database import get_db_connection
from fastapi import FastAPI, HTTPException, Depends
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field, EmailStr
from datetime import date, timedelta
from typing import Optional, Literal
from uuid import uuid4
from mysql.connector import IntegrityError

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


# Item endpoints

@app.get("/items")
def get_items():
    connection = get_db_connection()
    cursor = connection.cursor(dictionary=True)

    try:
        cursor.execute(PUBLIC_ITEM_QUERY)
        return cursor.fetchall()

    finally:
        cursor.close()
        connection.close()


@app.get("/items/{item_id}")
def get_item(item_id: int):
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

        return item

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


@app.post("/items", status_code=201)
def create_item(
    item: ItemCreate,
    current_user: dict = Depends(
        require_roles("student", "staff", "officer", "admin")
    )
):
    user_id = current_user["user_id"]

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
            SELECT retention_days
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
            SELECT location_id
            FROM locations
            WHERE location_id = %s
            """,
            (item.location_id,)
        )

        if cursor.fetchone() is None:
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

        connection.commit()

        return {
            "message": "Item created successfully",
            "item_id": cursor.lastrowid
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
            str(user.email).lower(),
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
