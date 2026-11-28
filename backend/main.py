"""FindIt backend application."""

from database import get_db_connection
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from datetime import date, timedelta
from typing import Optional, Literal
from uuid import uuid4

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


@app.get("/")
def home():
    return {"message": "FindIt Backend is running"}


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
    user_id: int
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
def create_item(item: ItemCreate):
    connection = get_db_connection()
    cursor = connection.cursor(dictionary=True)

    try:
        cursor.execute(
            "SELECT user_id FROM users WHERE user_id = %s",
            (item.user_id,)
        )

        if cursor.fetchone() is None:
            raise HTTPException(
                status_code=404,
                detail="User not found"
            )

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
            item.user_id,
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