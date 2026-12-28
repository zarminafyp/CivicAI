"""Centralized in-app notification service with idempotent event-key deduplication."""

import logging
from typing import Iterable, Optional

from sqlalchemy import func, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.exceptions import NotFoundException
from app.models.enums import UserRole
from app.models.notification import Notification
from app.models.user import User

logger = logging.getLogger(__name__)


def get_active_admin_ids(db: Session) -> list[int]:
    """Return IDs of all active Admin users eligible for system notifications."""
    stmt = (
        select(User.id)
        .where(User.role == UserRole.ADMIN, User.is_active.is_(True))
        .order_by(User.id.asc())
    )
    return list(db.scalars(stmt).all())


def create_notification(
    db: Session,
    user_id: int,
    title: str,
    message: str,
    notification_type: str,
    complaint_id: Optional[int] = None,
    event_key: Optional[str] = None,
) -> Optional[Notification]:
    """Add a notification inside the active transaction, skipping inactive users and duplicates.

    Does not commit so caller transactions remain atomic; rolls back only a nested
    savepoint if a duplicate (user_id, event_key) race occurs.
    """
    recipient = db.scalar(select(User).where(User.id == user_id))
    if recipient is None or not recipient.is_active:
        logger.debug("Skipping notification for missing/inactive user_id=%s", user_id)
        return None

    if event_key is not None:
        existing = db.scalar(
            select(Notification).where(
                Notification.user_id == user_id,
                Notification.event_key == event_key,
            )
        )
        if existing is not None:
            return existing

    notification = Notification(
        user_id=user_id,
        complaint_id=complaint_id,
        title=title[:160],
        message=message,
        notification_type=notification_type[:50],
        event_key=event_key[:160] if event_key else None,
        is_read=False,
    )

    try:
        with db.begin_nested():
            db.add(notification)
            db.flush()
    except IntegrityError:
        logger.debug(
            "Duplicate notification suppressed (user_id=%s, event_key=%s)",
            user_id,
            event_key,
        )
        if event_key is not None:
            return db.scalar(
                select(Notification).where(
                    Notification.user_id == user_id,
                    Notification.event_key == event_key,
                )
            )
        return None

    return notification


def notify_users(
    db: Session,
    user_ids: Iterable[int],
    title: str,
    message: str,
    notification_type: str,
    complaint_id: Optional[int] = None,
    event_key_prefix: Optional[str] = None,
) -> list[Notification]:
    """Create notifications for a deduplicated set of active user IDs."""
    created: list[Notification] = []
    seen_ids: set[int] = set()

    for uid in user_ids:
        if uid in seen_ids:
            continue
        seen_ids.add(uid)
        per_user_key = f"{event_key_prefix}:u{uid}" if event_key_prefix else None
        notif = create_notification(
            db=db,
            user_id=uid,
            title=title,
            message=message,
            notification_type=notification_type,
            complaint_id=complaint_id,
            event_key=per_user_key,
        )
        if notif is not None:
            created.append(notif)

    return created


def list_user_notifications(
    db: Session,
    user_id: int,
    is_read: Optional[bool] = None,
    page: int = 1,
    page_size: int = 20,
) -> tuple[list[Notification], int, int]:
    """List paginated notifications for user_id (newest first) along with unread_count."""
    base_stmt = select(Notification).where(Notification.user_id == user_id)
    if is_read is not None:
        base_stmt = base_stmt.where(Notification.is_read.is_(is_read))

    total = int(db.scalar(select(func.count()).select_from(base_stmt.subquery())) or 0)
    unread_count = get_unread_count(db, user_id)

    skip = (page - 1) * page_size
    items_stmt = (
        base_stmt.order_by(Notification.created_at.desc(), Notification.id.desc())
        .offset(skip)
        .limit(page_size)
    )
    items = list(db.scalars(items_stmt).all())
    return items, total, unread_count


def get_unread_count(db: Session, user_id: int) -> int:
    """Return efficient count of unread notifications for user_id."""
    stmt = (
        select(func.count())
        .select_from(Notification)
        .where(Notification.user_id == user_id, Notification.is_read.is_(False))
    )
    return int(db.scalar(stmt) or 0)


def mark_notification_read(
    db: Session,
    notification_id: int,
    user_id: int,
) -> Notification:
    """Mark a single owned notification as read (idempotent; 404 if missing or unowned)."""
    notification = db.scalar(
        select(Notification).where(
            Notification.id == notification_id,
            Notification.user_id == user_id,
        )
    )
    if notification is None:
        raise NotFoundException("Notification not found.")

    if not notification.is_read:
        notification.is_read = True
        db.add(notification)
        db.commit()
        db.refresh(notification)

    return notification


def mark_all_notifications_read(db: Session, user_id: int) -> int:
    """Mark all unread notifications for user_id as read in a single UPDATE query."""
    result = db.execute(
        update(Notification)
        .where(Notification.user_id == user_id, Notification.is_read.is_(False))
        .values(is_read=True)
    )
    db.commit()
    return int(result.rowcount or 0)
