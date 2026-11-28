"""FindIt backend application."""
from database import get_db_connection
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field
from datetime import date
from typing import Optional, Literal

app = FastAPI(title="FindIt API")


@app.get("/")
def home():
    """Check if the backend is running."""
    return {"message": "FindIt Backend is running"}
@app.get("/categories")
def get_categories():
    connection = get_db_connection()
    cursor = connection.cursor(dictionary=True)

    try:
        cursor.execute("SELECT * FROM categories")
        categories = cursor.fetchall()
        return categories
    finally:
        cursor.close()
        connection.close()

@app.get("/items")
def get_items():
    connection = get_db_connection()
    cursor = connection.cursor(dictionary=True)

    try:
        cursor.execute("SELECT * FROM items")
        items = cursor.fetchall()
        return items
    finally:
        cursor.close()
        connection.close()

@app.get("/items/{item_id}")
def get_item(item_id: int):
    connection = get_db_connection()
    cursor = connection.cursor(dictionary=True)

    try:
        cursor.execute(
            "SELECT * FROM items WHERE item_id = %s",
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
    title: str = Field(min_length=1, max_length=150)
    description: str
    item_type: Literal["lost", "found"]
    color: Optional[str] = Field(default=None, max_length=50)
    location: str = Field(min_length=1, max_length=255)
    event_date: date
    image_url: Optional[str] = Field(default=None, max_length=500)

@app.post("/items", status_code=201)
def create_item(item: ItemCreate):
    connection = get_db_connection()
    cursor = connection.cursor()

    try:
        cursor.execute("""
            INSERT INTO items
            (user_id, category_id, title, description,
             item_type, color, location, event_date, image_url)
            VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s)
        """, (
            item.user_id,
            item.category_id,
            item.title,
            item.description,
            item.item_type,
            item.color,
            item.location,
            item.event_date,
            item.image_url
        ))

        connection.commit()

        return {
            "message": "Item created successfully",
            "item_id": cursor.lastrowid
        }
    finally:
        cursor.close()
        connection.close()