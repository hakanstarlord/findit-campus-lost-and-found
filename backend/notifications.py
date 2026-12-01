"""FindIt Notification Module implementing the Observer Design Pattern (Issue #17)."""

from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from datetime import datetime
from typing import Any, Dict, List, Optional


@dataclass(frozen=True)
class Notification:
    """Domain entity representing a user notification (aligned with DB schema & FPA D8)."""

    user_id: int
    title: str
    message: str
    is_read: bool = False
    notification_id: Optional[int] = None
    created_at: Optional[datetime] = None


@dataclass(frozen=True)
class DomainEvent:
    """Event payload published by NotificationSubject to registered observers."""

    event_type: str  # "MATCH_FOUND" | "CLAIM_APPROVED" | "CLAIM_REJECTED"
    recipient_user_id: int
    payload: Dict[str, Any] = field(default_factory=dict)


class EventObserver(ABC):
    """Observer interface for reacting to FindIt domain events."""

    @abstractmethod
    def update(self, event: DomainEvent, cursor: Any = None) -> Optional[Notification]:
        """Handle a published domain event."""


class DatabaseNotificationObserver(EventObserver):
    """Concrete observer that formats domain events and persists them to the notifications table."""

    @staticmethod
    def build_notification(event: DomainEvent) -> Notification:
        p = event.payload
        item_label = (
            p.get("category_name", "Sensitive Item")
            if p.get("is_sensitive")
            else p.get("item_title", "Item")
        )

        if event.event_type == "MATCH_FOUND":
            score = p.get("match_score", 0)
            lost_title = p.get("lost_title", "your lost item")
            title = "Potential Match Found"
            message = (
                f"A potential match ({score:.0f}% similarity) was found for "
                f"'{lost_title}': {item_label}."
            )
        elif event.event_type == "CLAIM_APPROVED":
            note = p.get("verification_note", "")
            title = "Ownership Claim Approved"
            message = f"Your claim for '{item_label}' was approved."
            if note:
                message += f" Note: {note}"
        elif event.event_type == "CLAIM_REJECTED":
            note = p.get("verification_note", "")
            title = "Ownership Claim Rejected"
            message = f"Your claim for '{item_label}' was rejected."
            if note:
                message += f" Reason: {note}"
        else:
            title = str(p.get("title", "FindIt Notification"))
            message = str(p.get("message", "You have a new update."))

        return Notification(
            user_id=event.recipient_user_id,
            title=title[:150],
            message=message,
        )

    def update(self, event: DomainEvent, cursor: Any = None) -> Optional[Notification]:
        notification = self.build_notification(event)

        if cursor is not None:
            cursor.execute(
                """
                INSERT INTO notifications (user_id, title, message, is_read)
                VALUES (%s, %s, %s, FALSE)
                """,
                (notification.user_id, notification.title, notification.message),
            )

        return notification


class NotificationSubject:
    """Subject (Publisher) managing observers and dispatching domain events."""

    def __init__(self) -> None:
        self._observers: List[EventObserver] = []

    def attach(self, observer: EventObserver) -> None:
        if observer not in self._observers:
            self._observers.append(observer)

    def detach(self, observer: EventObserver) -> None:
        if observer in self._observers:
            self._observers.remove(observer)

    def notify(self, event: DomainEvent, cursor: Any = None) -> List[Optional[Notification]]:
        return [observer.update(event, cursor=cursor) for observer in self._observers]


def create_default_publisher() -> NotificationSubject:
    """Factory helper returning a NotificationSubject wired with DatabaseNotificationObserver."""
    subject = NotificationSubject()
    subject.attach(DatabaseNotificationObserver())
    return subject