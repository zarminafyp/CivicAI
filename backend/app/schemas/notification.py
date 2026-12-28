"""Pydantic schemas for in-app user notifications."""

from datetime import datetime
from typing import Optional

from pydantic import BaseModel, ConfigDict


class NotificationResponse(BaseModel):
    """User-facing representation of an in-app notification."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    complaint_id: Optional[int] = None
    title: str
    message: str
    notification_type: str
    is_read: bool
    created_at: datetime


class NotificationListResponse(BaseModel):
    """Paginated notification list with unread summary."""

    items: list[NotificationResponse]
    total: int
    page: int
    page_size: int
    unread_count: int


class UnreadNotificationCountResponse(BaseModel):
    """Unread notification counter for the authenticated user."""

    unread_count: int


class MarkAllNotificationsReadResponse(BaseModel):
    """Summary returned when marking all user notifications as read."""

    updated_count: int
